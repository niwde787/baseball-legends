import { simulateGame } from './game';
import { addLine, average, earnedRunAverage, emptyLine, slugging } from './stats';
import type { GameResult, Side, StatLine, Team } from './types';

export type TeamIndex = 0 | 1;
export interface SeriesGame { home: TeamIndex; result: GameResult }
export interface Series { teams: [Team, Team]; length: number; games: SeriesGame[]; neutralPark?: string }

/** Home field by game: 2-3-2 for a best of seven. */
export function homeTeam(game: number, length: number): TeamIndex {
  if (length === 7) return game >= 2 && game <= 4 ? 1 : 0;
  if (length === 5) return game === 2 || game === 3 ? 1 : 0;
  return (game % 2) as TeamIndex;
}

export const teamSide = (game: SeriesGame, team: TeamIndex): Side => (game.home === team ? 'home' : 'away');

export function seriesWins({ games }: Pick<Series, 'games'>): [number, number] {
  const wins: [number, number] = [0, 0];
  for (const game of games) wins[teamSide(game, 0) === game.result.winner ? 0 : 1]++;
  return wins;
}

export function seriesWinner(series: Series): TeamIndex | null {
  const [a, b] = seriesWins(series);
  const needed = Math.ceil(series.length / 2);
  return a >= needed ? 0 : b >= needed ? 1 : null;
}

export function playNext(series: Series, seed: number, record = true): SeriesGame {
  const played = series.games.length;
  const home = homeTeam(played, series.length);
  const away = home === 0 ? 1 : 0;
  const result = simulateGame(series.teams[away], series.teams[home], {
    seed, record, rotation: { away: played, home: played }, ...(series.neutralPark ? { stadium: series.neutralPark } : {}),
  });
  return { home, result };
}

export type PlayerTotals = { team: number; playerId: number; line: StatLine };

export function seriesTotals(series: Series): PlayerTotals[] {
  const totals = new Map<string, PlayerTotals>();
  for (const game of series.games) {
    for (const team of [0, 1] as const) {
      for (const [id, line] of Object.entries(game.result[teamSide(game, team)].stats)) {
        const key = `${team}:${id}`;
        let entry = totals.get(key);
        if (!entry) totals.set(key, (entry = { team, playerId: Number(id), line: emptyLine() }));
        addLine(entry.line, line);
      }
    }
  }
  return [...totals.values()];
}

/** The best player on the winning team: production, plus credit for doing it when it mattered. */
export function seriesMvp(series: Series): PlayerTotals | null {
  const winner = seriesWinner(series);
  if (winner === null) return null;
  let best: PlayerTotals | null = null;
  let bestScore = -Infinity;
  for (const entry of seriesTotals(series)) {
    if (entry.team !== winner) continue;
    const s = entry.line;
    let score = s.mvp * 0.3;
    if (s.ab > 0) {
      const singles = s.h - s.d - s.t - s.hr;
      score += singles * 0.7 + s.d * 1.5 + s.t * 2.2 + s.hr * 4 + s.rbi * 1.5 + s.r + s.bb * 0.6 - s.so * 0.4;
      if (s.ab >= 10 && average(s) > 0.32) score += 5;
      if (s.ab >= 10 && slugging(s) > 0.55) score += 5;
    }
    if (s.outs > 0) {
      score += s.w * 12 + s.sv * 7 + s.outs * 0.5 - s.pEarned * 2.5 + s.pStrikeouts * 0.5;
      const era = earnedRunAverage(s)!;
      if (s.outs >= 9) score += era < 2 ? 8 : era < 3 ? 4 : 0;
    }
    if (score > bestScore) { bestScore = score; best = entry; }
  }
  return best;
}
