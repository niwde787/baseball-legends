import { identities } from './data/teams';
import { stadiums } from './data/stadiums';
import { players } from './data/players';
import { simulateGame } from './game';
import { nextSeed, shuffle, type Rng } from './rng';
import { addLine, earnedRunAverage, emptyLine, ops } from './stats';
import { emptyTeam, fillTeam, rosterIds } from './teams';
import { PITCHER_SLOTS, type GameResult, type StatLine, type Team } from './types';

export const DIVISIONS = ['Legends', 'Icons'] as const;
export type Division = (typeof DIVISIONS)[number];
export const SEASON_DAYS = 90;
export const USER_TEAM = 0;

export interface SeasonTeam extends Team { division: Division }
export interface Fixture { day: number; away: number; home: number; score?: [away: number, home: number] }
export interface TeamRecord { w: number; l: number; scored: number; allowed: number }

/** Plain data only, so a season can be saved and picked up again later. */
export interface Season {
  teams: SeasonTeam[];
  fixtures: Fixture[];
  records: TeamRecord[];
  /** The next day to play, counting from 1. */
  day: number;
  /** Totals keyed by "team:player", because a pitcher can appear on two clubs. */
  totals: Record<string, StatLine>;
}

export function createSeason(userTeam: Team, rng: Rng): Season {
  const names = shuffle(identities.filter((i) => i.name !== userTeam.name), rng);
  // One league has room for one Polo Grounds.
  const polo = (name: string) => name.startsWith('Polo Grounds');
  const open = shuffle(stadiums.filter((s) => s.name !== userTeam.stadium), rng);
  const parks = open.filter((s) => !polo(s.name) || (!polo(userTeam.stadium) && s === open.find((o) => polo(o.name))));
  const teams: SeasonTeam[] = [{ ...userTeam, division: 'Legends' }];

  const hitters = new Set(rosterIds(userTeam));
  const uses = new Map<number, number>();
  const count = (id: number) => uses.set(id, (uses.get(id) ?? 0) + 1);
  for (const slot of PITCHER_SLOTS) { const id = userTeam.roster[slot]; if (id !== undefined) { count(id); count(id); } }

  for (let i = 1; i < 10; i++) {
    // There aren't 120 pitchers in the game, so some work for two clubs. Nobody works for three,
    // and nobody shares a pitcher with you.
    const unavailable = new Set(hitters);
    const least = Math.min(...allPitcherIds.map((id) => uses.get(id) ?? 0));
    const fresh = allPitcherIds.filter((id) => (uses.get(id) ?? 0) === least).length;
    for (const [id, n] of uses) if (n > (fresh >= 14 ? least : least + 1) || n >= 2) unavailable.add(id);
    const team = fillTeam(emptyTeam(names[i - 1]!.name, parks[i - 1]!.name), { rng, taken: unavailable, style: 'random' });
    for (const id of team.order) hitters.add(id);
    for (const slot of PITCHER_SLOTS) { const id = team.roster[slot]; if (id !== undefined) count(id); }
    teams.push({ ...team, division: i < 5 ? 'Legends' : 'Icons' });
  }

  return {
    teams, fixtures: createSchedule(teams.length, rng), day: 1, totals: {},
    records: teams.map(() => ({ w: 0, l: 0, scored: 0, allowed: 0 })),
  };
}

const allPitcherIds = players.filter((p) => p.pitching).map((p) => p.id);

/** Every team plays every day: ten meetings with each opponent, five of them at home. */
export function createSchedule(teamCount: number, rng: Rng): Fixture[] {
  const ring = shuffle(Array.from({ length: teamCount }, (_, i) => i), rng);
  const rounds: [number, number][][] = [];
  for (let round = 0; round < teamCount - 1; round++) {
    rounds.push(Array.from({ length: teamCount / 2 }, (_, i) => [ring[i]!, ring[teamCount - 1 - i]!]));
    ring.splice(1, 0, ring.pop()!);
  }
  const days: [number, number][][] = [];
  for (let block = 0; block < 10; block++) {
    for (const round of shuffle(rounds, rng)) days.push(round.map(([a, b]) => (block % 2 === 0 ? [a, b] : [b, a])));
  }
  return days.flatMap((games, i) => games.map(([away, home]) => ({ day: i + 1, away, home })));
}

export const isRegularSeasonOver = (season: Season) => season.day > SEASON_DAYS;
export const userFixture = (season: Season): Fixture | undefined =>
  season.fixtures.find((f) => f.day === season.day && (f.away === USER_TEAM || f.home === USER_TEAM));

/** Plays one team's game for the day without touching the standings yet. */
export function playFixture(season: Season, fixture: Fixture, seed: number, record: boolean): GameResult {
  const played = season.day - 1;
  return simulateGame(season.teams[fixture.away]!, season.teams[fixture.home]!, { seed, record, rotation: { away: played, home: played } });
}

/** Finishes the current day. Pass your own game's result if you've already watched it. */
export function playDay(season: Season, rng: Rng, userResult?: GameResult): Season {
  if (isRegularSeasonOver(season)) return season;
  const records = season.records.map((r) => ({ ...r }));
  const totals = { ...season.totals };
  const fixtures = season.fixtures.map((fixture) => {
    if (fixture.day !== season.day) return fixture;
    const isUser = fixture.away === USER_TEAM || fixture.home === USER_TEAM;
    const result = isUser && userResult ? userResult : playFixture(season, fixture, nextSeed(rng), false);
    for (const side of ['away', 'home'] as const) {
      const team = fixture[side];
      const mine = result[side].runs;
      const theirs = result[side === 'away' ? 'home' : 'away'].runs;
      const record = records[team]!;
      record.scored += mine;
      record.allowed += theirs;
      if (mine > theirs) record.w++; else record.l++;
      for (const [id, line] of Object.entries(result[side].stats)) {
        const key = `${team}:${id}`;
        totals[key] = addLine({ ...(totals[key] ?? emptyLine()) }, line);
      }
    }
    return { ...fixture, score: [result.away.runs, result.home.runs] as [number, number] };
  });
  return { ...season, fixtures, records, totals, day: season.day + 1 };
}

/** Best record first. Run difference breaks ties. */
export function standings(season: Season, division: Division): number[] {
  const order = season.teams.flatMap((t, i) => (t.division === division ? [i] : []));
  const diff = (i: number) => season.records[i]!.scored - season.records[i]!.allowed;
  return order.sort((a, b) => season.records[b]!.w - season.records[a]!.w || diff(b) - diff(a));
}

/** Division winners, with home field going to the better record. */
export function finalists(season: Season): [number, number] {
  const [a, b] = DIVISIONS.map((d) => standings(season, d)[0]!) as [number, number];
  return season.records[b]!.w > season.records[a]!.w ? [b, a] : [a, b];
}

export interface Totals { team: number; playerId: number; line: StatLine }
export const seasonTotals = (season: Season): Totals[] =>
  Object.entries(season.totals).map(([key, line]) => {
    const [team, playerId] = key.split(':').map(Number) as [number, number];
    return { team, playerId, line };
  });

export function awards(season: Season, division: Division): { hitters: Totals[]; pitchers: Totals[] } {
  const games = season.day - 1;
  const mine = seasonTotals(season).filter((t) => season.teams[t.team]!.division === division);
  const hitting = ({ line: s }: Totals) => s.hr * 1.5 + s.rbi * 0.75 + s.r * 0.75 + s.h * 0.5 + s.bb * 0.4 - s.so * 0.1 + ops(s) * 100;
  const pitching = ({ line: s }: Totals) => s.w * 6 + s.sv * 2 + s.pStrikeouts * 0.2 + s.outs / 6 + (4.5 - (earnedRunAverage(s) ?? 9)) * 20;
  return {
    hitters: mine.filter((t) => t.line.pa >= games * 3).sort((a, b) => hitting(b) - hitting(a)).slice(0, 3),
    pitchers: mine.filter((t) => t.line.outs >= games * 1.2).sort((a, b) => pitching(b) - pitching(a)).slice(0, 3),
  };
}
