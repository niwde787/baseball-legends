import { stadiums } from './data/stadiums';
import { simulateGame } from './game';
import { nextSeed, pick, type Rng } from './rng';
import { addLine, average, earnedRunAverage, emptyLine, onBase, slugging, whip } from './stats';
import { emptyTeam, fillTeam, rosterIds } from './teams';
import type { StatLine } from './types';

export interface Audit { games: number; runs: number; homeWins: number; extras: number; total: StatLine }
export const emptyAudit = (): Audit => ({ games: 0, runs: 0, homeWins: 0, extras: 0, total: emptyLine() });

/** Plays random teams against each other and adds up everything that happened. */
export function runAudit(audit: Audit, count: number, rng: Rng): Audit {
  const next: Audit = { ...audit, total: { ...audit.total } };
  for (let i = 0; i < count; i++) {
    const a = fillTeam(emptyTeam('Away', stadiums[0]!.name), { rng, style: 'random' });
    const b = fillTeam(emptyTeam('Home', pick(stadiums, rng).name), { rng, style: 'random', taken: rosterIds(a) });
    const game = simulateGame(a, b, { seed: nextSeed(rng), record: false, rotation: { away: i, home: i } });
    next.games++;
    next.runs += game.away.runs + game.home.runs;
    if (game.winner === 'home') next.homeWins++;
    if (game.innings > 9) next.extras++;
    for (const side of [game.away, game.home]) for (const line of Object.values(side.stats)) addLine(next.total, line);
  }
  return next;
}

export interface Check { label: string; value: number; low: number; high: number; digits: number; percent?: boolean }

/** Ranges are roughly what big-league seasons have produced since 1990. */
export function auditChecks({ games, runs, homeWins, extras, total: s }: Audit): Check[] {
  const inPlay = s.ab - s.so - s.hr + s.sf;
  return [
    { label: 'Runs per team', value: runs / games / 2, low: 4, high: 5.2, digits: 2 },
    { label: 'Batting average', value: average(s), low: 0.24, high: 0.275, digits: 3 },
    { label: 'On-base percentage', value: onBase(s), low: 0.31, high: 0.35, digits: 3 },
    { label: 'Slugging', value: slugging(s), low: 0.38, high: 0.45, digits: 3 },
    { label: 'Average on balls in play', value: (s.h - s.hr) / inPlay, low: 0.28, high: 0.31, digits: 3 },
    { label: 'Earned run average', value: earnedRunAverage(s) ?? 0, low: 3.7, high: 4.9, digits: 2 },
    { label: 'WHIP', value: whip(s) ?? 0, low: 1.25, high: 1.45, digits: 2 },
    { label: 'Walks', value: s.bb / s.pa, low: 0.075, high: 0.1, digits: 1, percent: true },
    { label: 'Strikeouts', value: s.so / s.pa, low: 0.14, high: 0.24, digits: 1, percent: true },
    { label: 'Home runs', value: s.hr / s.pa, low: 0.022, high: 0.036, digits: 1, percent: true },
    { label: 'Doubles', value: s.d / s.pa, low: 0.04, high: 0.052, digits: 1, percent: true },
    { label: 'Triples', value: s.t / s.pa, low: 0.003, high: 0.008, digits: 1, percent: true },
    { label: 'Double plays per team', value: s.dp / games / 2, low: 0.6, high: 0.95, digits: 2 },
    { label: 'Pitches per batter', value: s.pitches / s.pa, low: 3.6, high: 4, digits: 2 },
    { label: 'Swinging strikes', value: (s.swingsIn + s.swingsOut - s.contactIn - s.contactOut) / s.seen, low: 0.08, high: 0.125, digits: 1, percent: true },
    { label: 'Home team wins', value: homeWins / games, low: 0.49, high: 0.55, digits: 1, percent: true },
    { label: 'Extra innings', value: extras / games, low: 0.07, high: 0.11, digits: 1, percent: true },
  ];
}

