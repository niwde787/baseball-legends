import { getPlayer, players } from './data/players';
import { stadiums } from './data/stadiums';
import { simulateGame } from './game';
import { createRng } from './rng';
import { playNext, type Series } from './series';
import { assign, canAdd, emptyTeam, fillTeam, isPitcherSlot, PRESETS, rosterIds, slotRating, suggestOrder, suited } from './teams';
import { FIELD_SLOTS, PITCHER_SLOTS, type PlayEvent, type Slot, type Team } from './types';

/**
 * A room for two is a list of moves, and nothing else: who sat down, every pick, every pause. Both phones replay the same
 * list with `replay`, so both always see the same draft and the same game. A move that breaks the rules is skipped by both.
 */
export type Seat = 'host' | 'guest';
export type RoomKind = 'single' | 'series';
export interface Chair { uid: string; name: string; team: string; park: string }
/** `at` is the server's clock, in milliseconds. */
export interface Entry { by: Seat; at: number; do: string }
export interface Room { made: number; build: string; kind: RoomKind; clock: number; seats: { host: Chair; guest?: Chair }; log: Entry[] }

export const otherSeat = (seat: Seat): Seat => (seat === 'host' ? 'guest' : 'host');

/** What each side drafts. The other arms are handed out evenly at the end, so a draft takes minutes, not an hour. */
export const DRAFT_SLOTS: Record<RoomKind, readonly Slot[]> = {
  single: [...FIELD_SLOTS, 'SP1', 'CP1'],
  series: [...FIELD_SLOTS, 'SP1', 'SP2', 'SP3', 'SP4', 'CP1'],
};

/** Time to see who picks first, and then to see the game is about to begin. */
export const COUNTDOWN = 3000;
/** How late a pick may be before the other side can move things along. */
export const GRACE = 1500;

/** The moves, as short text so the database can check their size. */
export const moves = {
  start: () => 'start',
  pick: (id: number, slot: Slot) => `pick:${id}:${slot}`,
  /** The best player left, for whoever is on the clock. */
  auto: (pick: number) => `auto:${pick}`,
  ready: (game: number) => `ready:${game}`,
  play: (from: number, speed: number) => `play:${from}:${speed}`,
  hold: (from: number, speed: number) => `hold:${from}:${speed}`,
  again: (how: 'same' | 'draft') => `again:${how}`,
};

export interface Pick { seat: Seat; id: number; slot: Slot; auto: boolean }
export interface Tape { from: number; at: number; speed: number; playing: boolean; by: Seat | null }
export interface RoomGame { seed: number; tape: Tape }
export interface RoomState {
  phase: 'lobby' | 'draft' | 'play';
  kind: RoomKind;
  /** How many times these two have played before. The home side changes each time. */
  match: number;
  first: Seat;
  picks: Pick[];
  /** Whose pick it is, and when the clock runs out. */
  turn: Seat | null;
  deadline: number;
  teams: Record<Seat, Team>;
  ready: Record<Seat, boolean>;
  games: RoomGame[];
  want: Record<Seat, 'same' | 'draft' | null>;
}

/** Whose turn it is for a pick, in a draft that snakes: A, B, B, A, A, B, B... */
export const pickSeat = (first: Seat, pick: number): Seat => ((pick + 1) % 4 < 2 ? first : otherSeat(first));

export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h ^ (h >>> 15)) >>> 0;
}

export const openSlots = (kind: RoomKind, team: Team): Slot[] => DRAFT_SLOTS[kind].filter((slot) => team.roster[slot] === undefined);

/** The player who helps most: the one furthest ahead of who would still be there for that spot later. */
export function bestPick(kind: RoomKind, team: Team, taken: ReadonlySet<number>): { id: number; slot: Slot } | null {
  let best: { id: number; slot: Slot; gain: number } | null = null;
  for (const slot of openSlots(kind, team)) {
    const pool = suited(players.filter((p) => !taken.has(p.id) && canAdd(team, p, slot)), slot)
      .map((p) => ({ id: p.id, rating: slotRating(p, slot) }))
      .toSorted((a, b) => b.rating - a.rating || a.id - b.id);
    if (!pool.length) continue;
    const gain = pool[0]!.rating - pool[Math.min(12, pool.length - 1)]!.rating;
    if (!best || gain > best.gain) best = { id: pool[0]!.id, slot, gain };
  }
  return best && { id: best.id, slot: best.slot };
}

/** Hands out the arms nobody drafted, one each in turn, and sets both batting orders. */
export function finishTeams(teams: Record<Seat, Team>, first: Seat): Record<Seat, Team> {
  const done = { ...teams };
  PITCHER_SLOTS.forEach((slot, i) => {
    const order = i % 2 ? [first, otherSeat(first)] : [otherSeat(first), first];
    for (const seat of order) {
      if (done[seat].roster[slot] !== undefined) continue;
      const gone = new Set([...rosterIds(done.host), ...rosterIds(done.guest)]);
      const choice = suited(players.filter((p) => !gone.has(p.id) && canAdd(done[seat], p, slot)), slot).reduce((a, b) => (slotRating(b, slot) > slotRating(a, slot) ? b : a));
      done[seat] = assign(done[seat], slot, choice.id);
    }
  });
  for (const seat of ['host', 'guest'] as const) done[seat] = { ...done[seat], order: suggestOrder(done[seat]) };
  return done;
}

const nobody = () => ({ host: false, guest: false });

export function replay(room: Room): RoomState {
  const blank = (seat: Seat): Team => { const c = room.seats[seat]; return emptyTeam(c?.team ?? '', c?.park ?? room.seats.host.park); };
  const state: RoomState = {
    phase: 'lobby', kind: room.kind, match: 0, first: 'host', picks: [], turn: null, deadline: 0,
    teams: { host: blank('host'), guest: blank('guest') }, ready: nobody(), games: [], want: { host: null, guest: null },
  };
  const total = DRAFT_SLOTS[room.kind].length * 2;

  const openDraft = (at: number) => {
    state.phase = 'draft';
    state.first = hash(`first:${at}`) % 2 ? 'host' : 'guest';
    state.picks = [];
    state.teams = { host: blank('host'), guest: blank('guest') };
    state.ready = nobody();
    state.games = [];
    state.want = { host: null, guest: null };
    state.turn = pickSeat(state.first, 0);
    state.deadline = at + COUNTDOWN + room.clock * 1000;
  };

  const take = (seat: Seat, id: number, slot: Slot, auto: boolean, at: number) => {
    state.teams = { ...state.teams, [seat]: assign(state.teams[seat], slot, id) };
    state.picks = [...state.picks, { seat, id, slot, auto }];
    if (state.picks.length === total) {
      state.turn = null;
      state.teams = finishTeams(state.teams, state.first);
      state.phase = 'play';
      return;
    }
    state.turn = pickSeat(state.first, state.picks.length);
    state.deadline = at + room.clock * 1000;
  };

  for (const { by, at, do: move } of room.log) {
    const [what, a, b] = move.split(':');
    const seated = !!room.seats.guest;
    if (what === 'start' && state.phase === 'lobby' && seated) openDraft(at);
    else if (what === 'pick' && state.phase === 'draft' && state.turn === by) {
      const id = Number(a);
      const slot = b as Slot;
      const player = players.find((p) => p.id === id);
      const gone = rosterIds(state.teams[otherSeat(by)]).has(id);
      if (player && !gone && openSlots(room.kind, state.teams[by]).includes(slot) && canAdd(state.teams[by], player, slot)) take(by, id, slot, false, at);
    } else if (what === 'auto' && state.phase === 'draft' && state.turn && Number(a) === state.picks.length) {
      // Anyone may ask for a pick on their own turn. The other side has to wait for the clock.
      const seat = state.turn;
      if (by !== seat && at < state.deadline + GRACE) continue;
      const choice = bestPick(room.kind, state.teams[seat], rosterIds(state.teams[otherSeat(seat)]));
      if (choice) take(seat, choice.id, choice.slot, true, at);
    } else if (what === 'ready' && state.phase === 'play' && Number(a) === state.games.length + 1 && state.games.length < (room.kind === 'series' ? 7 : 1)) {
      state.ready = { ...state.ready, [by]: true };
      if (state.ready.host && state.ready.guest) {
        // Neither side can know this number ahead of time, because it comes from the moment the second one was ready.
        const seed = hash(`${state.match}:${state.games.length}:${at}:${state.picks.map((p) => p.id).join()}`) >>> 1;
        state.games = [...state.games, { seed, tape: { from: 1, at: at + COUNTDOWN, speed: 1, playing: true, by: null } }];
        state.ready = nobody();
      }
    } else if ((what === 'play' || what === 'hold') && state.games.length > 0) {
      const from = Number(a);
      const speed = Number(b);
      if (!Number.isInteger(from) || from < 1 || ![0, 1, 2].includes(speed)) continue;
      const last = state.games.at(-1)!;
      state.games = [...state.games.slice(0, -1), { ...last, tape: { from, at: Math.max(at, last.tape.by ? at : last.tape.at), speed, playing: what === 'play', by } }];
    } else if (what === 'again' && state.games.length > 0 && (a === 'same' || a === 'draft')) {
      state.want = { ...state.want, [by]: a };
      if (state.want.host !== state.want.guest) continue;
      state.match++;
      if (a === 'draft') openDraft(at);
      else { state.games = []; state.ready = nobody(); state.want = { host: null, guest: null }; }
    }
  }
  return state;
}

/** Every game started so far, played out. The host is team 0 and has home field first, and it changes with each rematch. */
export function roomSeries({ kind, teams, games, match }: Only<RoomState, 'kind' | 'teams' | 'games' | 'match'>): Series {
  const sides: [Team, Team] = match % 2 ? [teams.guest, teams.host] : [teams.host, teams.guest];
  let series: Series = { teams: sides, length: kind === 'series' ? 7 : 1, games: [] };
  for (const { seed } of games) series = { ...series, games: [...series.games, playNext(series, seed)] };
  return series;
}
type Only<T, K extends keyof T> = { [P in K]: T[P] };
export const seatOf = (match: number, team: 0 | 1): Seat => ((match % 2 === 1) === (team === 0) ? 'guest' : 'host');

/** Where the game is right now, given how long each play stays up. */
export function tapeAt(events: readonly PlayEvent[], tape: Tape, hold: (event: PlayEvent, speed: number) => number, now: number): { shown: number; next: number | null } {
  let shown = Math.min(tape.from, events.length);
  if (!tape.playing) return { shown, next: null };
  let due = tape.at + hold(events[shown - 1]!, tape.speed);
  while (shown < events.length && now >= due) { shown++; due += hold(events[shown - 1]!, tape.speed); }
  return { shown, next: shown < events.length ? due - now : null };
}

let print: string | null = null;
/** A short code for this version of the game. Two phones can only share a game if theirs match. */
export function buildPrint(): string {
  if (print) return print;
  const rng = createRng(1);
  const a = fillTeam(emptyTeam('A', 'Fenway Park'), { rng, style: 'best', eras: PRESETS[0]!.eras });
  const b = fillTeam(emptyTeam('B', 'Coors Field'), { rng, style: 'best', eras: PRESETS[3]!.eras, taken: rosterIds(a) });
  const text = [1, 2, 3].map((seed) => JSON.stringify(simulateGame(a, b, { seed }).events)).join() + bestPick('series', a, new Set())?.id + players.map((p) => p.id + p.name).join() + JSON.stringify(stadiums);
  return (print = hash(text).toString(36));
}

export const slotKind = (slot: Slot) => (isPitcherSlot(slot) ? 'arm' : 'bat');
export const pickName = ({ id }: Pick) => getPlayer(id).name;
