import { average, earnedRunAverage, formatEra, formatRate, ops, whip } from './stats';
import type { StatLine } from './types';

export interface Entry { team: number; playerId: number; line: StatLine }
export interface Board { title: string; rows: { entry: Entry; value: string }[] }

/** Rate stats need enough playing time to qualify: 2.5 PA per game for bats, about 2/3 inning per game for arms. */
export function leaderboards(entries: Entry[], games: number, size = 5): { batting: Board[]; pitching: Board[] } {
  const bats = entries.filter((e) => e.line.pa >= games * 2.5);
  const arms = entries.filter((e) => e.line.outs >= Math.max(3, games * 2 * (games > 10 ? 1 : 0.75)));
  const board = (title: string, pool: Entry[], value: (s: StatLine) => number, format: (x: number) => string, lowFirst = false): Board => ({
    title,
    rows: pool
      .filter((e) => lowFirst || value(e.line) > 0)
      .sort((a, b) => (lowFirst ? value(a.line) - value(b.line) : value(b.line) - value(a.line)) || b.line.mvp - a.line.mvp)
      .slice(0, size)
      .map((entry) => ({ entry, value: format(value(entry.line)) })),
  });
  return {
    batting: [
      board('Batting average', bats, average, formatRate), board('Home runs', entries, (s) => s.hr, String),
      board('Runs batted in', entries, (s) => s.rbi, String), board('OPS', bats, ops, formatRate), board('Stolen bases', entries, (s) => s.sb, String),
    ],
    pitching: [
      board('ERA', arms, (s) => earnedRunAverage(s) ?? Infinity, formatEra, true), board('Strikeouts', entries, (s) => s.pStrikeouts, String),
      board('Wins', entries, (s) => s.w, String), board('Saves', entries, (s) => s.sv, String),
      board('WHIP', arms, (s) => whip(s) ?? Infinity, formatEra, true),
    ],
  };
}
