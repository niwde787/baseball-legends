import { describe, expect, it } from 'vitest';
import { simulateGame } from '../src/engine/game';
import type { GameResult, StatLine, TeamResult } from '../src/engine/types';
import { twoTeams } from './helpers';

const games: GameResult[] = Array.from({ length: 1500 }, (_, i) => {
  const [a, b] = twoTeams(i);
  return simulateGame(a, b, { seed: i * 7 + 1, rotation: { away: i, home: i } });
});
const sum = (team: TeamResult, key: keyof StatLine) => Object.values(team.stats).reduce((t, s) => t + s[key], 0);
const each = (check: (game: GameResult, mine: TeamResult, theirs: TeamResult) => void) => {
  for (const g of games) { check(g, g.away, g.home); check(g, g.home, g.away); }
};

describe('a simulated game', () => {
  it('replays exactly from the same seed, with or without play-by-play', () => {
    const [a, b] = twoTeams(5);
    const first = simulateGame(a, b, { seed: 99 });
    expect(simulateGame(a, b, { seed: 99 })).toEqual(first);
    expect({ ...simulateGame(a, b, { seed: 99, record: false }), events: [] }).toEqual({ ...first, events: [] });
  });

  it('never ends tied, and the line score adds up', () => {
    each((g, mine, theirs) => {
      expect(mine.runs).not.toBe(theirs.runs);
      expect(mine.line.reduce((x, y) => x + y, 0)).toBe(mine.runs);
      expect(g[g.winner].runs).toBe(Math.max(mine.runs, theirs.runs));
    });
  });

  it('does not count walks, hit batters or sacrifices as at-bats', () => {
    each((g, mine) => {
      for (const [id, s] of Object.entries(mine.stats)) {
        const bunts = g.events.filter((e) => e.outcome === 'bunt' && e.batterId === Number(id)).length;
        expect(s.pa).toBe(s.ab + s.bb + s.hbp + s.sf + bunts);
        expect(s.h).toBeLessThanOrEqual(s.ab);
      }
    });
  });

  it('books every run, hit, walk and strikeout on both sides', () => {
    each((_, mine, theirs) => {
      expect(sum(mine, 'r')).toBe(mine.runs);
      expect(sum(theirs, 'pRuns')).toBe(mine.runs);
      expect(sum(theirs, 'pEarned')).toBeLessThanOrEqual(mine.runs);
      expect(sum(mine, 'rbi')).toBeLessThanOrEqual(mine.runs);
      expect(sum(theirs, 'pHits')).toBe(sum(mine, 'h'));
      expect(mine.hits).toBe(sum(mine, 'h'));
      expect(sum(theirs, 'pWalks')).toBe(sum(mine, 'bb'));
      expect(sum(theirs, 'pHitBatters')).toBe(sum(mine, 'hbp'));
      expect(sum(theirs, 'pStrikeouts')).toBe(sum(mine, 'so'));
      expect(sum(theirs, 'pHomers')).toBe(sum(mine, 'hr'));
    });
  });

  it('records three outs every half inning until the last one', () => {
    for (const g of games) {
      expect(sum(g.home, 'outs')).toBe(g.away.line.length * 3);
      const homeOuts = sum(g.away, 'outs');
      if (g.walkOff) expect(homeOuts).toBeLessThan(g.home.line.length * 3);
      else expect(homeOuts).toBe(g.home.line.length * 3);
    }
  });

  it('skips the bottom of the ninth when the home team already leads', () => {
    const skipped = games.filter((g) => g.innings === 9 && g.home.line.length === 8);
    expect(skipped.length).toBeGreaterThan(400);
    for (const g of skipped) expect(g.winner).toBe('home');
  });

  it('ends on the winning run in a walk-off', () => {
    const walkOffs = games.filter((g) => g.walkOff);
    expect(walkOffs.length).toBeGreaterThan(40);
    for (const g of walkOffs) {
      const last = g.events.findLast((e) => e.kind === 'play')!;
      expect(g.winner).toBe('home');
      if (last.outcome !== 'homer') expect(g.home.runs - g.away.runs).toBe(1);
    }
  });

  it('starts a runner on second for both teams in extra innings', () => {
    const halves = games.flatMap((g) => g.events.filter((e) => e.kind === 'inning' && e.inning > 9));
    expect(halves.length).toBeGreaterThan(100);
    for (const h of halves) expect(h.bases[1]).not.toBeNull();
    expect(halves.some((h) => !h.top && h.score.away > h.score.home)).toBe(true);
  });

  it('gives neither side an edge in extra innings', () => {
    const extras = Array.from({ length: 12000 }, (_, i) => { const [a, b] = twoTeams(i % 300); return simulateGame(a, b, { seed: i + 50000, record: false }); }).filter((g) => g.innings > 9);
    const home = extras.filter((g) => g.winner === 'home').length / extras.length;
    expect(home).toBeGreaterThan(0.45);
    expect(home).toBeLessThan(0.55);
  });

  it('awards one win, one loss and at most one save, by the rules', () => {
    for (const g of games) {
      const win = g[g.winner];
      const lose = g[g.winner === 'home' ? 'away' : 'home'];
      expect([sum(win, 'w'), sum(win, 'l'), sum(lose, 'w'), sum(lose, 'l')]).toEqual([1, 0, 0, 1]);
      if (g.winningPitcher === win.pitchers[0] && win.pitchers.length > 1) expect(win.stats[g.winningPitcher]!.outs).toBeGreaterThanOrEqual(15);
      expect(sum(lose, 'sv')).toBe(0);
      if (g.savePitcher !== null) {
        expect(g.savePitcher).toBe(win.pitchers.at(-1));
        expect(g.savePitcher).not.toBe(g.winningPitcher);
      }
    }
  });

  it('keeps errors and unearned runs', () => {
    expect(games.reduce((t, g) => t + g.home.errors + g.away.errors, 0) / games.length).toBeGreaterThan(0.6);
    expect(games.some((g) => sum(g.home, 'pEarned') < g.away.runs)).toBe(true);
  });

  it('only bunts to move a runner, and only a man on base can move up on a wild pitch', () => {
    let [bunts, wild, thrownOut, onWild] = [0, 0, 0, 0];
    for (const g of games) g.events.forEach((e, i) => {
      const before = g.events[i - 1];
      if (/thrown out at/.test(e.text)) { thrownOut++; expect(['single', 'double', 'triple']).toContain(e.outcome); expect(e.outs).toBeGreaterThan(0); }
      if (e.outcome === 'bunt') {
        bunts++;
        expect(before!.outs).toBeLessThan(2);
        expect(before!.bases[0] ?? before!.bases[1]).not.toBeNull();
        expect(e.outs).toBe(before!.outs + 1);
      }
      if (e.kind === 'wild') {
        wild++;
        onWild += e.runs!;
        expect(before!.bases.some((b) => b !== null)).toBe(true);
        expect(e.outs).toBe(before!.outs);
        expect(e.runs).toBe(before!.bases[2] === null ? 0 : 1);
      }
    });
    for (const n of [bunts, wild, thrownOut, onWild]) expect(n).toBeGreaterThan(100);
  });

  it('shows every error on the live scoreboard', () => {
    for (const g of games) expect(g.events.filter((e) => e.error).length).toBe(g.away.errors + g.home.errors);
  });

  it('accounts for every batter: he scores, makes an out, or is still on base', () => {
    for (const g of games) {
      let reached = 0;
      let runs = 0;
      for (const e of g.events) {
        const on = e.bases.filter((x) => x !== null);
        expect(new Set(on).size).toBe(on.length);
        if (e.kind === 'inning') { reached = on.length; runs = 0; }
        if (e.kind !== 'play' && e.kind !== 'wild') continue;
        if (e.kind === 'play') reached++;
        runs += e.runs!;
        // A walk-off stops play the moment the winning run scores, with others still running.
        const ended = g.walkOff && e.inning === g.innings && !e.top && e.score.home > e.score.away;
        if (e.outs < 3 && !ended) expect(reached).toBe(runs + e.outs + on.length);
      }
    }
  });

  it('sees at least three pitches in every strikeout and four in every walk', () => {
    for (const g of games.slice(0, 300)) for (const e of g.events) {
      if (e.outcome === 'strikeout') expect(e.pitches).toBeGreaterThanOrEqual(3);
      if (e.outcome === 'walk') expect(e.pitches).toBeGreaterThanOrEqual(4);
    }
  });
});
