import { describe, expect, it } from 'vitest';
import { players } from '../src/engine/data/players';
import { bestPick, buildPrint, COUNTDOWN, DRAFT_SLOTS, GRACE, moves, openSlots, otherSeat, pickSeat, replay, roomSeries, seatOf, tapeAt, type Entry, type Room, type RoomKind, type Seat } from '../src/engine/room';
import { seriesWinner } from '../src/engine/series';
import { canAdd, isComplete, rosterIds } from '../src/engine/teams';

const chair = (name: string, team: string, park: string) => ({ uid: name, name, team, park });
const open = (kind: RoomKind = 'single'): Room => ({ made: 1, build: buildPrint(), kind, clock: 30, seats: { host: chair('Ana', 'Owls', 'Fenway Park'), guest: chair('Ben', 'Bills', 'Coors Field') }, log: [] });
const act = (room: Room, by: Seat, move: string, after = 1000): Room => ({ ...room, log: [...room.log, { by, do: move, at: (room.log.at(-1)?.at ?? 1_000_000) + after } satisfies Entry] });
const drafted = (kind: RoomKind = 'single') => {
  let room = act(open(kind), 'host', moves.start());
  for (let i = 0; i < DRAFT_SLOTS[kind].length * 2; i++) room = act(room, replay(room).turn!, moves.auto(i));
  return room;
};

describe('the draft', () => {
  it('snakes, and gives both sides the same number of picks', () => {
    expect(Array.from({ length: 8 }, (_, i) => pickSeat('host', i))).toEqual(['host', 'guest', 'guest', 'host', 'host', 'guest', 'guest', 'host']);
    const { picks } = replay(drafted());
    expect(picks.filter((p) => p.seat === 'host')).toHaveLength(11);
  });

  it('ends with two full teams that share nobody', () => {
    for (const kind of ['single', 'series'] as const) {
      const { teams, phase } = replay(drafted(kind));
      expect(phase).toBe('play');
      expect(isComplete(teams.host) && isComplete(teams.guest)).toBe(true);
      expect([...rosterIds(teams.host)].filter((id) => rosterIds(teams.guest).has(id))).toEqual([]);
    }
  });

  it('skips picks that are out of turn, already taken, or at the wrong position', () => {
    let room = act(open(), 'host', moves.start());
    const first = replay(room).turn!;
    const second = otherSeat(first);
    const team = replay(room).teams[first];
    const shortstop = players.find((p) => canAdd(team, p, 'SS'))!;
    const pitcher = players.find((p) => p.pitching && !p.batting)!;
    room = act(room, second, moves.pick(shortstop.id, 'SS'));
    room = act(room, first, moves.pick(pitcher.id, 'SS'));
    room = act(room, first, moves.pick(shortstop.id, 'RP1'));
    room = act(room, first, 'pick:999999:SS');
    room = act(room, first, 'nonsense');
    expect(replay(room).picks).toHaveLength(0);
    room = act(room, first, moves.pick(shortstop.id, 'SS'));
    room = act(room, second, moves.pick(shortstop.id, 'SS'));
    expect(replay(room).picks).toEqual([{ seat: first, id: shortstop.id, slot: 'SS', auto: false }]);
    expect(replay(room).turn).toBe(second);
  });

  it('lets the other side move things along only once the clock has run out', () => {
    const room = act(open(), 'host', moves.start());
    const { turn, deadline } = replay(room);
    const wait = deadline - room.log[0]!.at;
    expect(wait).toBe(COUNTDOWN + 30_000);
    expect(replay(act(room, otherSeat(turn!), moves.auto(0), wait)).picks).toHaveLength(0);
    expect(replay(act(room, otherSeat(turn!), moves.auto(0), wait + GRACE)).picks).toHaveLength(1);
    // Both phones may ask at once. The second one is for a pick that's already made.
    const twice = act(act(room, otherSeat(turn!), moves.auto(0), wait + GRACE), turn!, moves.auto(0));
    expect(replay(twice).picks).toHaveLength(1);
  });

  it('starts starters and closes with closers', () => {
    const { teams } = replay(drafted('series'));
    for (const { roster } of [teams.host, teams.guest]) {
      const saves = (slot: 'SP1' | 'SP4' | 'SP6' | 'CP1') => players.find((p) => p.id === roster[slot])!.pitching!.sv;
      expect(saves('CP1')).toBeGreaterThanOrEqual(100);
      for (const slot of ['SP1', 'SP4', 'SP6'] as const) expect(saves(slot)).toBeLessThan(400);
    }
  });

  it('can always find someone for every open spot', () => {
    const { teams, turn } = replay(act(open('series'), 'guest', moves.start()));
    expect(openSlots('series', teams[turn!])).toHaveLength(14);
    expect(bestPick('series', teams[turn!], new Set())).not.toBeNull();
  });
});

describe('playing together', () => {
  const both = (room: Room, move: string) => act(act(room, 'host', move), 'guest', move);

  it('needs both sides ready, then gives both the same game', () => {
    const waiting = act(drafted(), 'host', moves.ready(1));
    expect(replay(waiting).games).toHaveLength(0);
    expect(replay(act(waiting, 'host', moves.ready(1))).games).toHaveLength(0);
    const room = act(waiting, 'guest', moves.ready(1));
    const [here, there] = [roomSeries(replay(room)), roomSeries(replay(structuredClone(room)))];
    expect(here.games[0]!.result.events).toEqual(there.games[0]!.result.events);
    expect(here.games[0]!.result.stadium).toBe('Fenway Park');
  });

  it('keeps both phones on the same play through pauses and speed changes', () => {
    let room = both(drafted(), moves.ready(1));
    const { events } = roomSeries(replay(room)).games[0]!.result;
    const hold = (_: unknown, speed: number) => [1500, 700, 260][speed]!;
    const start = replay(room).games[0]!.tape.at;
    expect(tapeAt(events, replay(room).games[0]!.tape, hold, start - 1)).toEqual({ shown: 1, next: 701 });
    expect(tapeAt(events, replay(room).games[0]!.tape, hold, start + 7000).shown).toBe(11);
    room = act(room, 'guest', moves.hold(11, 1), 12_000);
    expect(tapeAt(events, replay(room).games[0]!.tape, hold, start + 9e6)).toEqual({ shown: 11, next: null });
    room = act(room, 'host', moves.play(11, 2), 60_000);
    const { tape } = replay(room).games[0]!;
    expect(tapeAt(events, tape, hold, tape.at + 2600).shown).toBe(21);
    expect(tapeAt(events, tape, hold, tape.at + 9e6)).toEqual({ shown: events.length, next: null });
    expect(replay(act(room, 'host', 'play:-4:9')).games[0]!.tape).toEqual(tape);
  });

  it('plays a best of seven to four wins', () => {
    let room = drafted('series');
    while (seriesWinner(roomSeries(replay(room))) === null) room = both(room, moves.ready(replay(room).games.length + 1));
    const series = roomSeries(replay(room));
    expect(series.games.length).toBeGreaterThanOrEqual(4);
    expect(new Set(series.games.map((g) => g.result.seed)).size).toBe(series.games.length);
  });

  it('starts over only when both want the same thing, and changes the home side', () => {
    const room = both(drafted(), moves.ready(1));
    const split = act(act(room, 'host', moves.again('same')), 'guest', moves.again('draft'));
    expect(replay(split).match).toBe(0);
    const same = replay(act(split, 'guest', moves.again('same')));
    expect([same.match, same.games.length, same.phase]).toEqual([1, 0, 'play']);
    expect(roomSeries({ ...same, games: replay(room).games }).games[0]!.result.stadium).toBe('Coors Field');
    expect([seatOf(0, 0), seatOf(0, 1), seatOf(1, 0), seatOf(1, 1)]).toEqual(['host', 'guest', 'guest', 'host']);
    const fresh = replay(act(split, 'host', moves.again('draft')));
    expect([fresh.phase, fresh.picks.length, fresh.match]).toEqual(['draft', 0, 1]);
  });
});
