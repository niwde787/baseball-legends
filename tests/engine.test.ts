import { describe, expect, it } from 'vitest';
import { checkHitter, checkPitcher, checkSeason, fillerTeam, hitters, pitchers } from '../src/engine/accuracy';
import { checkSeasons, contexts, unseenSeasons } from '../src/engine/data/history';
import { getPlayer, players } from '../src/engine/data/players';
import { getStadium, stadiums } from '../src/engine/data/stadiums';
import { champion, createDerby, DERBY_SIZES, nextMatch, playMatch, randomField } from '../src/engine/derby';
import { matchupRates } from '../src/engine/matchup';
import { ownSeason, projectAcrossEras } from '../src/engine/projection';
import { careerAverage, careerEra, careerOnBase, careerSlugging } from '../src/engine/stats';
import { createRng } from '../src/engine/rng';
import { createSchedule, createSeason, finalists, isRegularSeasonOver, playDay, SEASON_DAYS } from '../src/engine/season';
import { homeTeam, playNext, seriesMvp, seriesWinner, seriesWins, type Series } from '../src/engine/series';
import { simulateGame } from '../src/engine/game';
import { assign, canAdd, canPlay, emptyTeam, fillTeam, isComplete, remove, rosterIds } from '../src/engine/teams';
import { ALL_SLOTS, FIELD_SLOTS, PITCHER_SLOTS } from '../src/engine/types';
import { twoTeams } from './helpers';

const named = (name: string) => players.find((p) => p.name === name)!;

describe('matchups', () => {
  it('always gives sensible chances', () => {
    const arms = players.filter((p) => p.pitching);
    for (const b of players.filter((p) => p.batting)) for (const p of arms) for (const stadium of [stadiums[0]!, getStadium('Coors Field')]) {
      const r = matchupRates(b, p, { stadium, fatigue: 2 });
      const { doublePlay, ...chances } = r;
      expect(doublePlay).toBeGreaterThan(0.3);
      for (const x of Object.values(chances)) { expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(0.6); }
      expect(r.bb + r.so + r.hr).toBeLessThan(0.95);
    }
  });

  it('judges pitchers against their own league, so eras meet on even terms', () => {
    const ruthVsCole = matchupRates(named('Babe Ruth'), named('Gerrit Cole'));
    const judgeVsGrove = matchupRates(named('Aaron Judge'), named('Lefty Grove'));
    expect(ruthVsCole.so).toBeLessThan(0.32);
    expect(judgeVsGrove.so).toBeGreaterThan(0.15);
  });

  it('lets parks, gloves and tired arms matter', () => {
    const [b, p] = [named('Mike Schmidt'), named('Tom Seaver')];
    const at = (name: string) => matchupRates(b, p, { stadium: getStadium(name) });
    expect(at('Coors Field').hr).toBeGreaterThan(at('Oracle Park').hr * 1.3);
    expect(at('Oracle Park').triple).toBeGreaterThan(at('Fenway Park').triple * 1.5);
    expect(matchupRates(b, p, { defense: 9 }).hit).toBeLessThan(matchupRates(b, p, { defense: 5 }).hit);
    expect(matchupRates(b, p, { fatigue: 2 }).hr).toBeGreaterThan(matchupRates(b, p).hr);
    expect(matchupRates(b, named('Bob Gibson')).hit).not.toBe(matchupRates(b, named('Jim Kaat')).hit);
  });
});

describe('teams', () => {
  it('fills a full roster with nobody out of position', () => {
    for (let i = 0; i < 300; i++) for (const team of twoTeams(i)) {
      expect(isComplete(team)).toBe(true);
      expect(rosterIds(team).size).toBe(21);
      for (const slot of ALL_SLOTS) expect(canPlay(getPlayer(team.roster[slot]!), slot)).toBe(true);
    }
  });

  it('never bats a pitcher who was not picked as a hitter', () => {
    for (let i = 0; i < 1000; i++) for (const team of twoTeams(i)) {
      expect([...team.order].sort()).toEqual(FIELD_SLOTS.map((s) => team.roster[s]!).sort());
    }
  });

  it('keeps your picks when it fills the rest', () => {
    let team = assign(emptyTeam('Mine', 'Fenway Park'), 'RF', named('Roberto Clemente').id);
    team = assign(team, 'CP1', named('Mariano Rivera').id);
    const full = fillTeam(team, { rng: createRng(1), style: 'best', eras: ['modern'] });
    expect(full.roster.RF).toBe(named('Roberto Clemente').id);
    expect(full.roster.CP1).toBe(named('Mariano Rivera').id);
    expect(isComplete(full)).toBe(true);
  });

  it('lets a two-way player pitch and DH, but nobody else hold two spots', () => {
    const ohtani = named('Shohei Ohtani');
    const team = assign(emptyTeam('Mine', 'Fenway Park'), 'DH', ohtani.id);
    expect(canAdd(team, ohtani, 'SP1')).toBe(true);
    expect(canAdd(assign(team, 'SP1', ohtani.id), ohtani, 'SP2')).toBe(false);
    const judge = named('Aaron Judge');
    expect(canAdd(assign(team, 'LF', judge.id), judge, 'RF')).toBe(false);
    expect(remove(team, 'DH').order).toEqual([]);
  });

  it('plays a two-way starter without mixing up his numbers', () => {
    const [a, b] = twoTeams(3);
    const ohtani = named('Shohei Ohtani').id;
    const cleaned = Object.values(b.roster).includes(ohtani) ? twoTeams(4)[1] : b;
    const team = fillTeam(assign(assign({ ...a, roster: {}, order: [] }, 'DH', ohtani), 'SP1', ohtani), { rng: createRng(2), style: 'random', taken: rosterIds(cleaned) });
    const line = simulateGame(team, cleaned, { seed: 4 }).away.stats[ohtani]!;
    expect(line.pa).toBeGreaterThan(2);
    expect(line.outs).toBeGreaterThan(0);
  });
});

describe('a series', () => {
  it('uses 2-3-2 and stops when someone clinches', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((g) => homeTeam(g, 7))).toEqual([0, 0, 1, 1, 1, 0, 0]);
    for (let i = 0; i < 100; i++) {
      const series: Series = { teams: twoTeams(i), length: 7, games: [] };
      while (seriesWinner(series) === null) series.games.push(playNext(series, i * 100 + series.games.length));
      expect(Math.max(...seriesWins(series))).toBe(4);
      expect(seriesMvp(series)!.team).toBe(seriesWinner(series));
    }
  });
});

describe('a season', () => {
  it('schedules 90 full days with a 5-5 split against everyone', () => {
    const fixtures = createSchedule(10, createRng(1));
    expect(fixtures).toHaveLength(450);
    for (let day = 1; day <= SEASON_DAYS; day++) {
      expect(new Set(fixtures.filter((f) => f.day === day).flatMap((f) => [f.away, f.home])).size).toBe(10);
    }
    for (let a = 0; a < 10; a++) for (let b = 0; b < 10; b++) if (a !== b) expect(fixtures.filter((f) => f.away === a && f.home === b)).toHaveLength(5);
  });

  it('plays to the end with numbers that add up, and survives being saved', () => {
    const rng = createRng(7);
    let season = createSeason(twoTeams(1)[0], rng);
    for (const team of season.teams) expect(isComplete(team)).toBe(true);
    const uses = new Map<number, number>();
    for (const team of season.teams) for (const slot of PITCHER_SLOTS) uses.set(team.roster[slot]!, (uses.get(team.roster[slot]!) ?? 0) + 1);
    expect(Math.max(...uses.values())).toBe(2);
    for (const slot of PITCHER_SLOTS) expect(uses.get(season.teams[0]!.roster[slot]!)).toBe(1);
    const hitters = season.teams.flatMap((t) => t.order);
    expect(new Set(hitters).size).toBe(90);

    while (!isRegularSeasonOver(season)) season = playDay(JSON.parse(JSON.stringify(season)), rng);
    expect(season.records.every((r) => r.w + r.l === 90)).toBe(true);
    expect(season.records.reduce((t, r) => t + r.w, 0)).toBe(450);
    expect(Object.values(season.totals).reduce((t, s) => t + s.r, 0)).toBe(season.records.reduce((t, r) => t + r.scored, 0));
    const [a, b] = finalists(season);
    expect(season.teams[a]!.division).not.toBe(season.teams[b]!.division);
    expect(JSON.stringify(season).length).toBeLessThan(400_000);
  });
});

describe('the derby', () => {
  it('always finds a champion, with believable totals', () => {
    let homers = 0;
    let rounds = 0;
    for (let i = 0; i < 200; i++) {
      const rng = createRng(i);
      let derby = createDerby(randomField(rng), 'Wrigley Field');
      while (champion(derby) === null) derby = playMatch(derby, nextMatch(derby), rng);
      expect(derby.matches.every((m) => m.result)).toBe(true);
      for (const m of derby.matches) for (const r of m.result!.rounds) { homers += r.homers; rounds++; }
    }
    expect(homers / rounds).toBeGreaterThan(12);
    expect(homers / rounds).toBeLessThan(24);
  });

  it('works with two or ten hitters', () => {
    const matchups = { 2: 1, 10: 9 } as const;
    for (const size of DERBY_SIZES) for (let i = 0; i < 60; i++) {
      const rng = createRng(i);
      const field = randomField(rng, size);
      expect(new Set(field).size).toBe(size);
      let derby = createDerby(field, 'Yankee Stadium');
      while (champion(derby) === null) derby = playMatch(derby, nextMatch(derby), rng);
      expect(derby.matches).toHaveLength(matchups[size]);
      // Everybody but the champion loses exactly once.
      const losers = derby.matches.map((m) => m.seeds.find((s) => s !== m.result!.winner));
      expect(new Set([...losers, champion(derby)]).size).toBe(size);
    }
    expect(() => createDerby(randomField(createRng(1)).slice(0, 8), 'Yankee Stadium')).toThrow();
  });
  it('keeps hitters you already picked when the size changes', () => {
    const two = randomField(createRng(1), 2);
    const ten = randomField(createRng(2), 10, two);
    expect(ten.slice(0, 2)).toEqual(two);
    expect(randomField(createRng(3), 2, ten)).toEqual(two);
  });
});

const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
const miss = (pairs: [number, number][]) => mean(pairs.map(([a, b]) => Math.abs(a - b)));

describe('the record', () => {
  it('holds the real career totals', () => {
    expect(named('Babe Ruth').batting).toMatchObject({ hr: 714, h: 2873, ab: 8398 });
    expect(named('Hank Aaron').batting).toMatchObject({ hr: 755, h: 3771, rbi: 2297 });
    expect(named('Ty Cobb').batting!.h).toBe(4189);
    expect(named('Rickey Henderson').batting!.sb).toBe(1406);
    expect(named('Roberto Clemente').batting!.h).toBe(3000);
    expect(named('Cy Young').pitching!.w).toBe(511);
    expect(named('Nolan Ryan').pitching!.so).toBe(5714);
    expect(named('Mariano Rivera').pitching!.sv).toBe(652);
  });

  it('has league context for every player', () => {
    for (const p of players) {
      if (p.batting) expect(contexts[p.id]!.bat!.lg.every((x) => x > 0 && x < 0.5)).toBe(true);
      if (p.pitching) expect(contexts[p.id]!.arm!.lg.every((x) => x > 0 && x < 0.5)).toBe(true);
    }
  });
});

describe('historical accuracy', () => {
  it('gives every hitter his real line back in his own league', () => {
    for (const p of hitters.filter((x) => x.batting!.pa > 3000)) {
      const own = ownSeason(p);
      expect(Math.abs(own.avg - careerAverage(p.batting!))).toBeLessThan(0.012);
      expect(Math.abs(own.obp - careerOnBase(p.batting!))).toBeLessThan(0.014);
      expect(Math.abs(own.slg - careerSlugging(p.batting!))).toBeLessThan(0.022);
    }
  });

  it('scores runs the way real seasons did', () => {
    const rng = createRng(5);
    const checks = Object.keys(checkSeasons).map((s) => checkSeason(s, 1500, rng));
    expect(miss(checks.map((c) => [c.real, c.simulated]))).toBeLessThan(0.15);
    for (const c of checks) expect(Math.abs(c.real - c.simulated)).toBeLessThan(0.35);
  });

  it('does as well on seasons that were never used to set it up', () => {
    const rng = createRng(15);
    const checks = Object.keys(unseenSeasons).map((s) => checkSeason(s, 1500, rng));
    expect(Object.keys(unseenSeasons).some((s) => s in checkSeasons)).toBe(false);
    expect(miss(checks.map((c) => [c.real, c.simulated]))).toBeLessThan(0.18);
  });

  it('plays hitters and pitchers close to their real careers', () => {
    const rng = createRng(6);
    const bats = hitters.filter((_, i) => i % 4 === 0).map((p) => checkHitter(p, 3000, rng, fillerTeam(rng, p.id)));
    expect(miss(bats.map((x) => [x.real.avg, x.simulated.avg]))).toBeLessThan(0.01);
    expect(miss(bats.map((x) => [x.real.slg, x.simulated.slg]))).toBeLessThan(0.022);
    const arms = pitchers.map((p) => checkPitcher(p, 700, rng, fillerTeam(rng, p.id)));
    expect(miss(arms.map((x) => [careerEra(x.player.pitching!), x.simulated]))).toBeLessThan(0.16);
    // No lean toward hitters or pitchers.
    expect(Math.abs(mean(arms.map((x) => x.simulated - careerEra(x.player.pitching!))))).toBeLessThan(0.05);
  });

  it('lets the men who ran, run', () => {
    const per = (name: string) => { const p = named(name); const rng = createRng(9); let sb = 0; for (let i = 0; i < 400; i++) { const t = fillTeam(assign(emptyTeam('A', 'Fenway Park'), 'LF', p.id), { rng, style: 'random' }); const o = fillTeam(emptyTeam('B', 'Fenway Park'), { rng, style: 'random', taken: rosterIds(t) }); sb += simulateGame(t, o, { seed: i, record: false }).away.stats[p.id]!.sb; } return (sb / 400) * 162; };
    // He really averaged 74 per 162 games.
    expect(per('Rickey Henderson')).toBeGreaterThan(60);
    expect(per('Rickey Henderson')).toBeLessThan(90);
    expect(per('Ted Williams')).toBeLessThan(6);
  });

  it('projects believable seasons in every era', () => {
    for (const p of hitters) for (const l of projectAcrossEras(p)) { expect(l.hr).toBeLessThan(85); expect(l.avg).toBeGreaterThan(0.17); expect(l.avg).toBeLessThan(0.42); }
  });
});
