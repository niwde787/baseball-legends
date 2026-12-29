import { describe, expect, it } from 'vitest';
import { DRAFT_SLOTS, moves, replay, type Room, type RoomKind, type Seat } from '../src/engine/room';
import { games, pct, ranked, resultId, title, verdict, type Row } from '../src/net/records';

const room = (kind: RoomKind): Room => {
  const chair = (name: string) => ({ uid: name, name, team: 'Owls', park: 'Fenway Park' });
  let r: Room = { made: 1000, build: '', kind, clock: 30, seats: { host: chair('Ana'), guest: chair('Ben') }, log: [] };
  const act = (by: Seat, move: string) => { r = { ...r, log: [...r.log, { by, do: move, at: (r.log.length + 1) * 1000 }] }; };
  act('host', moves.start());
  for (let i = 0; i < DRAFT_SLOTS[kind].length * 2; i++) act(replay(r).turn!, moves.auto(i));
  act('host', moves.ready(1)); act('guest', moves.ready(1));
  return r;
};
const row = (name: string, w: number, l: number, s = 0): Row => ({ uid: name, name, team: 'Owls', w, l, s, at: 0 });

describe('records', () => {
  it('has both phones report a game the same way, in a form the database accepts', () => {
    const r = room('single');
    expect(verdict(replay(r))).toBe(verdict(replay(structuredClone(r))));
    expect(verdict(replay(r))).toMatch(/^(host|guest):\d{1,2}-\d{1,2}$/);
    const [seat, score] = verdict(replay(r)).split(':');
    const [host, guest] = score!.split('-').map(Number);
    expect(seat).toBe(host! > guest! ? 'host' : 'guest');
    // One game of a best of seven never wins the series.
    expect(verdict(replay(room('series')))).not.toContain(':S');
  });
  it('gives every game its own number', () => {
    expect(resultId('K7XQ4', room('single'), 0, 1)).toMatch(/^[A-Za-z0-9]{8,40}$/);
    expect(resultId('K7XQ4', room('single'), 0, 1)).not.toBe(resultId('K7XQ4', room('single'), 1, 1));
  });
  it('ranks people only after five games', () => {
    const rows = [row('One', 1, 0), row('Forty', 40, 10, 2), row('Five', 5, 0, 1), row('None', 0, 0)];
    expect(ranked(rows, 'wins').map((r) => r.name)).toEqual(['Forty', 'Five']);
    expect(ranked(rows, 'pct').map((r) => r.name)).toEqual(['Five', 'Forty']);
    expect(ranked(rows, 'series').map((r) => r.name)).toEqual(['Forty', 'Five']);
  });
  it('names ranks by how much and how well someone has played', () => {
    expect([row('', 4, 0), row('', 3, 4), row('', 6, 4), row('', 15, 5), row('', 40, 10)].map(title)).toEqual(['Rookie', 'Everyday player', 'All-Star', 'MVP', 'Hall of Famer']);
    expect([games(row('', 0, 0)), pct(row('', 0, 0))]).toEqual([0, 0]);
  });
});
