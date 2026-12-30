import { getPlayer, players } from './data/players';
import { eraEnvironments } from './data/history';
import { leagueRates, runValue } from './matchup';
import { pick, type Rng } from './rng';
import {
  ALL_SLOTS, FIELD_SLOTS, PITCHER_SLOTS, RELIEF_SLOTS,
  type EraId, type FieldSlot, type PitcherSlot, type Player, type Position, type Roster, type Slot, type Team,
} from './types';

export const isPitcherSlot = (slot: Slot): slot is PitcherSlot => (PITCHER_SLOTS as readonly Slot[]).includes(slot);
export const isTwoWay = (player: Player) => !!player.batting && !!player.pitching;

const FIELD_POSITION: Record<FieldSlot, Position> = { C: 'C', '1B': '1B', '2B': '2B', '3B': '3B', SS: 'SS', LF: 'OF', CF: 'OF', RF: 'OF', DH: 'DH' };

export function canPlay(player: Player, slot: Slot): boolean {
  if (isPitcherSlot(slot)) return !!player.pitching;
  if (!player.batting) return false;
  return slot === 'DH' || player.positions.includes(FIELD_POSITION[slot]);
}

/** A two-way player can pitch and be the DH, so he may fill one slot of each kind. */
export function canAdd(team: Team, player: Player, slot: Slot): boolean {
  if (!canPlay(player, slot)) return false;
  const current = ALL_SLOTS.filter((s) => s !== slot && team.roster[s] === player.id);
  if (current.length === 0) return true;
  if (!isTwoWay(player) || current.length > 1) return false;
  const [held] = current;
  return (held === 'DH' && isPitcherSlot(slot)) || (slot === 'DH' && isPitcherSlot(held!));
}

export const rosterIds = (team: Team): Set<number> => new Set(Object.values(team.roster));
export const emptySlots = (team: Team): Slot[] => ALL_SLOTS.filter((slot) => team.roster[slot] === undefined);
export const isComplete = (team: Team): boolean => emptySlots(team).length === 0 && team.order.length === 9;

export function assign(team: Team, slot: Slot, playerId: number): Team {
  const roster: Roster = { ...team.roster, [slot]: playerId };
  if (isPitcherSlot(slot)) return { ...team, roster };
  const previous = team.roster[slot];
  const order = previous !== undefined && team.order.includes(previous)
    ? team.order.map((id) => (id === previous ? playerId : id))
    : [...team.order, playerId];
  return { ...team, roster, order };
}

export function remove(team: Team, slot: Slot): Team {
  const roster: Roster = { ...team.roster };
  const id = roster[slot];
  delete roster[slot];
  return { ...team, roster, order: isPitcherSlot(slot) ? team.order : team.order.filter((x) => x !== id) };
}

// --- Ratings ------------------------------------------------------------------------------------

const batValue = new Map(players.filter((p) => p.batting).map((p) => [p.id, runValue(leagueRates(eraEnvironments.modern, { batter: p }))]));
const armValue = new Map(players.filter((p) => p.pitching).map((p) => [p.id, -runValue(leagueRates(eraEnvironments.modern, { pitcher: p }))]));
const batScale = percentiles(batValue);
const armScale = percentiles(armValue);

function percentiles(values: Map<number, number>): Map<number, number> {
  const sorted = [...values].sort((a, b) => a[1] - b[1]);
  return new Map(sorted.map(([id], i) => [id, Math.round(65 + (34 * i) / (sorted.length - 1))]));
}

/** 65 to 99, by where he ranks among everyone in the game at that job. */
export const battingRating = (id: number) => batScale.get(id) ?? 0;
export const pitchingRating = (id: number) => armScale.get(id) ?? 0;

export function slotRating(player: Player, slot: Slot): number {
  return isPitcherSlot(slot) ? pitchingRating(player.id) : battingRating(player.id);
}

export function teamRating(team: Team): { bats: number; arms: number } {
  const mean = (slots: readonly Slot[]) => {
    const ratings = slots.flatMap((slot) => (team.roster[slot] === undefined ? [] : [slotRating(getPlayer(team.roster[slot]), slot)]));
    return ratings.length ? Math.round(ratings.reduce((a, b) => a + b, 0) / ratings.length) : 0;
  };
  return { bats: mean(FIELD_SLOTS), arms: mean(PITCHER_SLOTS) };
}

const isReliever = (player: Player) => (player.pitching?.sv ?? 0) >= 100 && player.pitching!.gs < 400;
/** Starters start and closers close. Falls back to everyone when nobody of the right kind is left. */
export function suited(pool: Player[], slot: Slot): Player[] {
  if (!isPitcherSlot(slot)) return pool;
  const right = pool.filter((p) => isReliever(p) === !slot.startsWith('SP'));
  return right.length ? right : pool;
}

// --- Building teams -----------------------------------------------------------------------------

export interface FillOptions {
  rng: Rng;
  /** Players already on another team. */
  taken?: ReadonlySet<number>;
  /** `best` takes the top-rated player left. `random` takes anyone who can play there. */
  style: 'best' | 'random';
  eras?: readonly EraId[];
}

/** Fills whatever is empty and leaves everyone already chosen where he is. */
export function fillTeam(team: Team, { rng, taken = new Set(), style, eras }: FillOptions): Team {
  let result = team;
  // Scarce positions first, so a flexible player doesn't use up the only shortstop.
  const queue: Slot[] = ['C', 'SS', '3B', '2B', '1B', 'CF', 'LF', 'RF', 'DH', 'CP1', 'SP1', 'SP2', 'SP3', 'SP4', 'SP5', 'SP6', 'RP5', 'RP4', 'RP3', 'RP2', 'RP1'];
  for (const slot of queue) {
    if (result.roster[slot] !== undefined) continue;
    const mine = rosterIds(result);
    const free = players.filter((p) => !taken.has(p.id) && !mine.has(p.id) && canPlay(p, slot));
    const inEra = eras ? free.filter((p) => eras.includes(p.era)) : free;
    let pool = inEra.length ? inEra : free;
    if (isPitcherSlot(slot)) {
      const wantsReliever = slot === 'CP1' || slot === 'RP5' || slot === 'RP4';
      const suited = pool.filter((p) => isReliever(p) === wantsReliever);
      if (suited.length) pool = suited;
    }
    if (!pool.length) continue;
    const choice = style === 'best' ? pool.reduce((a, b) => (slotRating(b, slot) > slotRating(a, slot) ? b : a)) : pick(pool, rng);
    result = assign(result, slot, choice.id);
  }
  return result.order.length === 9 ? { ...result, order: suggestOrder(result) } : result;
}

/**
 * You pick first, so anyone you take leaves the other team. His spot goes to the best man left from the same time, and
 * nothing else about that team changes.
 */
export function makeRoom(rival: Team, mine: Team, rng: Rng): Team {
  const taken = rosterIds(mine);
  const lost = ALL_SLOTS.filter((slot) => taken.has(rival.roster[slot] ?? -1));
  if (!lost.length) return rival;
  const eras = [...new Set(lost.map((slot) => getPlayer(rival.roster[slot]!).era))];
  const full = fillTeam(lost.reduce(remove, rival), { rng, taken, style: 'best', eras });
  return lost.reduce((team, slot) => (full.roster[slot] === undefined ? remove(team, slot) : assign(team, slot, full.roster[slot])), rival);
}

/** Batting order by role: get on base at the top, the best bats at 2 to 4, and the weakest last. */
export function suggestOrder(team: Team): number[] {
  const remaining = FIELD_SLOTS.flatMap((slot) => team.roster[slot] ?? []).map((id) => {
    const player = getPlayer(id);
    const r = leagueRates(eraEnvironments.modern, { batter: player });
    const hits = (1 - r.bb - r.hbp - r.so - r.hr) * r.hit;
    return { id, onBase: r.bb + r.hbp + r.hr + hits + (player.speed ?? 5) * 0.004, power: r.hr * 2.5 + hits * r.double, value: runValue(r) };
  });
  const take = (key: 'onBase' | 'power' | 'value') => {
    const best = remaining.reduce((a, b) => (b[key] > a[key] ? b : a));
    remaining.splice(remaining.indexOf(best), 1);
    return best.id;
  };
  const third = take('value');
  const second = take('value');
  const cleanup = take('power');
  const leadoff = take('onBase');
  return [leadoff, second, third, cleanup, take('power'), take('value'), take('value'), take('value'), take('value')];
}

export const emptyTeam = (name: string, stadium: string): Team => ({ name, stadium, roster: {}, order: [] });

export interface Preset { id: string; label: string; eras: EraId[] }
export const PRESETS: readonly Preset[] = [
  { id: 'golden', label: 'Golden Age', eras: ['dead', '30s', '50s'] },
  { id: 'seventies', label: '’70s and ’80s', eras: ['70s', '80s'] },
  { id: 'nineties', label: '’90s', eras: ['90s'] },
  { id: 'modern', label: 'Modern', eras: ['modern'] },
];

/** Problems that would stop a game, in words the setup screen can show. */
export function teamProblems(team: Team): string[] {
  const open = emptySlots(team);
  const bats = open.filter((s) => !isPitcherSlot(s)).length;
  const arms = open.filter(isPitcherSlot).length;
  const problems: string[] = [];
  if (bats) problems.push(`${bats} ${bats === 1 ? 'hitter' : 'hitters'}`);
  if (arms) problems.push(`${arms} ${arms === 1 ? 'pitcher' : 'pitchers'}`);
  return problems;
}

export const isBullpenSlot = (slot: Slot) => (RELIEF_SLOTS as readonly Slot[]).includes(slot);
