import { describe, expect, it } from 'vitest';
import { getPlayer, players } from '../src/engine/data/players';
import { createRng } from '../src/engine/rng';
import { canPlay, emptyTeam, fillTeam, isComplete, makeRoom, PRESETS, rosterIds } from '../src/engine/teams';
import { ALL_SLOTS } from '../src/engine/types';

describe('picking your team first', () => {
  it('gives you anyone, and finds the opponent a replacement', () => {
    for (let i = 0; i < 400; i++) {
      const rng = createRng(i);
      const pick = (name: string) => fillTeam(emptyTeam(name, 'Fenway Park'), { rng, style: i % 2 ? 'best' : 'random', ...(i % 3 ? { eras: PRESETS[i % 4]!.eras } : {}) });
      const [mine, before] = [pick('Mine'), pick('Theirs')];
      const after = makeRoom(before, mine, rng);
      expect(isComplete(after)).toBe(true);
      const ids = rosterIds(mine);
      for (const slot of ALL_SLOTS) {
        const id = after.roster[slot]!;
        expect(ids.has(id)).toBe(false);
        expect(canPlay(getPlayer(id), slot)).toBe(true);
        // Only the spots you took change.
        if (!ids.has(before.roster[slot]!)) expect(id).toBe(before.roster[slot]);
      }
      before.order.forEach((id, at) => { if (!ids.has(id)) expect(after.order[at]).toBe(id); });
      expect(new Set(after.order).size).toBe(9);
    }
  });

  it('leaves the opponent alone when nobody is shared, even with open spots', () => {
    const rng = createRng(3);
    const mine = fillTeam(emptyTeam('Mine', 'Fenway Park'), { rng, style: 'best' });
    const theirs = { ...emptyTeam('Theirs', 'Fenway Park'), roster: { SS: players.find((p) => p.positions.includes('SS') && !rosterIds(mine).has(p.id))!.id } };
    expect(makeRoom(theirs, mine, rng)).toBe(theirs);
  });
});
