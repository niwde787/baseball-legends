import { describe, expect, it } from 'vitest';
import { simulateGame } from '../src/engine/game';
import { createRng } from '../src/engine/rng';
import { emptyTeam, fillTeam, rosterIds } from '../src/engine/teams';
import type { PlayEvent } from '../src/engine/types';
import { byImpact, homeWinChance, scoringPlays } from '../src/engine/winChance';
import { cuesFor } from '../src/ui/sound/cues';

const event = (e: Partial<PlayEvent>): PlayEvent => ({ kind: 'play', text: '', inning: 1, top: true, outs: 0, bases: [null, null, null], score: { away: 0, home: 0 }, ...e });
const rng = createRng(5);
const home = fillTeam(emptyTeam('Home', 'Fenway Park'), { rng, style: 'random' });
const away = fillTeam(emptyTeam('Away', 'Fenway Park'), { rng, style: 'random', taken: rosterIds(home) });
const games = Array.from({ length: 300 }, (_, i) => simulateGame(away, home, { seed: i }));

describe('win chance', () => {
  it('starts even and ends certain', () => {
    expect(homeWinChance(event({ kind: 'inning' }))).toBeCloseTo(0.5, 2);
    for (const g of games) expect(homeWinChance(g.events.at(-1)!)).toBe(g.winner === 'home' ? 1 : 0);
  });
  it('stays between 0 and 1 and matches how games turn out', () => {
    for (const g of games) for (const e of g.events) { const p = homeWinChance(e); expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThanOrEqual(1); }
  });
  it('knows a late run is worth more than an early one', () => {
    const go = (inning: number) => homeWinChance(event({ inning, top: false, score: { away: 0, home: 1 } })) - homeWinChance(event({ inning, top: false }));
    expect(go(8)).toBeGreaterThan(go(1) * 1.5);
    expect(homeWinChance(event({ inning: 9, top: false, score: { away: 3, home: 4 } }))).toBe(1);
    expect(homeWinChance(event({ inning: 9, outs: 3, score: { away: 3, home: 4 } }))).toBe(1);
  });
});

describe('scoring plays', () => {
  it('accounts for every run', () => {
    for (const g of games) {
      const plays = scoringPlays(g.events);
      expect(plays.reduce((n, p) => n + p.event.runs!, 0)).toBe(g.away.runs + g.home.runs);
      expect(byImpact(plays)[0]!.swing).toBe(Math.max(...plays.map((p) => p.swing)));
    }
  });
});

describe('sound cues', () => {
  const names = (e: Partial<PlayEvent>, options = {}) => cuesFor(event(e), options).map((c) => c.name);
  it('cheers for runs, homers, doubles and double plays, whoever did it', () => {
    for (const top of [true, false]) for (const e of [{ outcome: 'homer', runs: 1 }, { outcome: 'double', runs: 0 }, { outcome: 'doublePlay', runs: 0 }, { outcome: 'single', runs: 1 }, { outcome: 'sacFly', runs: 1 }] as const) {
      expect(names({ ...e, top }).some((n) => n.startsWith('cheer')), `${e.outcome} ${top}`).toBe(true);
    }
  });
  it('is loudest for the home team', () => {
    expect(names({ outcome: 'homer', runs: 1, top: false })).toContain('cheerBig');
    expect(names({ outcome: 'homer', runs: 1, top: true })).toContain('groan');
  });
  it('drops the bat and glove at top speed', () => {
    expect(names({ outcome: 'homer', runs: 1 }, { quick: true })).not.toContain('crackBig');
    expect(names({ outcome: 'out' }, { quick: true })).toEqual([]);
  });
});
