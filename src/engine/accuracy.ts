import { checkSeasons, contexts } from './data/history';
import { players } from './data/players';
import { stadiums } from './data/stadiums';
import { simulateGame } from './game';
import type { Environment } from './matchup';
import { nextSeed, type Rng } from './rng';
import { addLine, average, careerAverage, careerEra, careerOnBase, careerSlugging, earnedRunAverage, emptyLine, onBase, slugging } from './stats';
import { emptyTeam, fillTeam } from './teams';
import { FIELD_SLOTS, type Player, type StatLine, type Team } from './types';

export interface SeasonCheck { season: string; real: number; simulated: number }

/** Plays a real league season with average players and compares the scoring with what really happened. */
export function checkSeason(season: string, games: number, rng: Rng): SeasonCheck {
  const environment = checkSeasons[season]!;
  const team = fillTeam(emptyTeam('League', stadiums[0]!.name), { rng, style: 'random' });
  let runs = 0;
  for (let i = 0; i < games; i++) {
    const g = simulateGame(team, team, { seed: nextSeed(rng), record: false, league: { environment, bats: 'average', arms: 'average' } });
    runs += g.away.runs + g.home.runs;
  }
  return { season, real: environment.runs, simulated: runs / games / 2 };
}

const ownLeague = (c: { lg: readonly number[]; sd: readonly number[]; err: number; dp: number }): Environment => ({ lg: c.lg, sd: c.sd, sdArm: c.sd, err: c.err, dp: c.dp, runs: 0 });

export interface HitterCheck { player: Player; real: { avg: number; obp: number; slg: number; hr: number }; simulated: { avg: number; obp: number; slg: number; hr: number } }

/** Puts a hitter in every lineup spot against average pitching from his own leagues, for about `pa` trips to the plate. */
export function checkHitter(player: Player, pa: number, rng: Rng, filler: Team): HitterCheck {
  const environment = ownLeague(contexts[player.id]!.bat!);
  const team: Team = { ...filler, order: FIELD_SLOTS.map(() => player.id) };
  const line = emptyLine();
  while (line.pa < pa) {
    const g = simulateGame(team, filler, { seed: nextSeed(rng), record: false, league: { environment, bats: 'real', arms: 'average' } });
    addLine(line, g.away.stats[player.id]!);
  }
  const b = player.batting!;
  return {
    player,
    real: { avg: careerAverage(b), obp: careerOnBase(b), slg: careerSlugging(b), hr: (b.hr / b.pa) * 650 },
    simulated: { avg: average(line), obp: onBase(line), slg: slugging(line), hr: (line.hr / line.pa) * 650 },
  };
}

export interface PitcherCheck { player: Player; real: number; simulated: number }

/** Starts a pitcher against average hitters from his own leagues and compares his ERA with the real one. */
export function checkPitcher(player: Player, starts: number, rng: Rng, filler: Team): PitcherCheck {
  const c = contexts[player.id]!.arm!;
  // The hitters he really faced, pitchers included where they batted.
  const environment = ownLeague({ ...c, lg: [...c.cmp, c.lg[5]!, c.lg[6]!], sd: [...c.sd, 1, 1] });
  const team: Team = { ...filler, roster: { ...filler.roster, SP1: player.id } };
  const line: StatLine = emptyLine();
  for (let i = 0; i < starts; i++) addLine(line, simulateGame(filler, team, { seed: nextSeed(rng), record: false, league: { environment, bats: 'average', arms: 'real' } }).home.stats[player.id]!);
  return { player, real: careerEra(player.pitching!), simulated: earnedRunAverage(line)! };
}

/** A team nobody under test is on. */
export const fillerTeam = (rng: Rng, avoid: number): Team => fillTeam(emptyTeam('Average', stadiums[0]!.name), { rng, style: 'random', taken: new Set([avoid]) });
export const hitters = players.filter((p) => p.batting);
export const pitchers = players.filter((p) => p.pitching);
