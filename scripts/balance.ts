// Checks that hitters and pitchers meet on even terms when players from every era are mixed. Run with: npx vite-node scripts/balance.ts
import { eraEnvironments } from '../src/engine/data/history';
import { players } from '../src/engine/data/players';
import { simulateGame } from '../src/engine/game';
import { leagueRates, runValue } from '../src/engine/matchup';
import { createRng, nextSeed } from '../src/engine/rng';
import { emptyTeam, fillTeam, PRESETS, rosterIds } from '../src/engine/teams';

const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
const bats = players.filter((p) => p.batting);
const arms = players.filter((p) => p.pitching);
const modern = eraEnvironments.modern;
const league = runValue(leagueRates(modern));
const edge = (rates: number[]) => (mean(rates) - league) * 38;
console.log('Runs a game better than average, everyone measured in today’s league');
console.log('  hitters ', edge(bats.map((batter) => runValue(leagueRates(modern, { batter })))).toFixed(2));
console.log('  pitchers', (-edge(arms.map((pitcher) => runValue(leagueRates(modern, { pitcher }))))).toFixed(2));

const rng = createRng(77);
for (const [label, eras] of [['Random teams', undefined], ...PRESETS.map((p) => [p.label, p.eras] as const)] as const) {
  let [runs, n, homeWins] = [0, 0, 0];
  for (let i = 0; i < 6000; i++) {
    const a = fillTeam(emptyTeam('A', 'Nationals Park'), { rng, style: 'random', ...(eras ? { eras } : {}) });
    const b = fillTeam(emptyTeam('B', 'Nationals Park'), { rng, style: 'random', taken: rosterIds(a), ...(eras ? { eras } : {}) });
    const g = simulateGame(a, b, { seed: nextSeed(rng), record: false, rotation: { away: i % 6, home: i % 6 } });
    runs += g.away.runs + g.home.runs; n += 2; if (g.winner === 'home') homeWins++;
  }
  console.log(`${label.padEnd(16)} ${(runs / n).toFixed(2)} runs a team, home side wins ${((homeWins / 6000) * 100).toFixed(1)}%`);
}
