import { nextSeed, type Rng } from './rng';
import { playNext, seriesWinner, type Series } from './series';
import type { Team } from './types';

export interface Odds { played: number; wins: [number, number]; /** How many series went each number of games. */ lengths: Record<number, number>; runs: [number, number]; games: number }

export const emptyOdds = (): Odds => ({ played: 0, wins: [0, 0], lengths: {}, runs: [0, 0], games: 0 });

/** Plays `count` more series and adds them to the running total. Home field swaps every time. */
export function runOdds(odds: Odds, a: Team, b: Team, length: number, count: number, rng: Rng): Odds {
  const next: Odds = { ...odds, wins: [...odds.wins], runs: [...odds.runs], lengths: { ...odds.lengths } };
  for (let i = 0; i < count; i++) {
    const swap = next.played % 2 === 1;
    const series: Series = { teams: swap ? [b, a] : [a, b], length, games: [] };
    while (seriesWinner(series) === null) series.games.push(playNext(series, nextSeed(rng), false));
    const winner = seriesWinner(series)!;
    next.wins[swap ? (winner === 0 ? 1 : 0) : winner]++;
    next.lengths[series.games.length] = (next.lengths[series.games.length] ?? 0) + 1;
    for (const { home, result } of series.games) {
      const homeIsA = (home === 0) !== swap;
      next.runs[0] += homeIsA ? result.home.runs : result.away.runs;
      next.runs[1] += homeIsA ? result.away.runs : result.home.runs;
      next.games++;
    }
    next.played++;
  }
  return next;
}
