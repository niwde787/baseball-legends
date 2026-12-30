// Compares the engine with real history. Run with: npm run accuracy
import { checkHitter, checkPitcher, checkSeason, fillerTeam, hitters, pitchers } from '../src/engine/accuracy';
import { checkSeasons, unseenSeasons } from '../src/engine/data/history';
import { createRng } from '../src/engine/rng';

const rng = createRng(1908);
const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
const correlation = (a: number[], b: number[]) => { const [ma, mb] = [mean(a), mean(b)]; let ab = 0, aa = 0, bb = 0; a.forEach((x, i) => { ab += (x - ma) * (b[i]! - mb); aa += (x - ma) ** 2; bb += (b[i]! - mb) ** 2; }); return ab / Math.sqrt(aa * bb); };

console.log('Runs per team per game      real  simulated');
for (const [label, set] of [['used to set up the engine', checkSeasons], ['never seen by the engine', unseenSeasons]] as const) {
const seasons = Object.keys(set).map((s) => checkSeason(s, 4000, rng));
for (const s of seasons) console.log(`  ${s.season.padEnd(24)} ${s.real.toFixed(2)}  ${s.simulated.toFixed(2)}  ${(s.simulated - s.real >= 0 ? '+' : '') + (s.simulated - s.real).toFixed(2)}`);
console.log(`  ${seasons.length} seasons ${label}: average miss ${mean(seasons.map((s) => Math.abs(s.simulated - s.real))).toFixed(3)}, bias ${mean(seasons.map((s) => s.simulated - s.real)).toFixed(3)}`);
}

const bats = hitters.map((p) => checkHitter(p, 6000, rng, fillerTeam(rng, p.id)));
for (const key of ['avg', 'obp', 'slg', 'hr'] as const) {
  const [a, b] = [bats.map((x) => x.real[key]), bats.map((x) => x.simulated[key])];
  console.log(`${bats.length} hitters, ${key.padEnd(3)}: average miss ${mean(a.map((x, i) => Math.abs(x - b[i]!))).toFixed(3)}, bias ${(mean(b) - mean(a)).toFixed(3)}, correlation ${correlation(a, b).toFixed(3)}`);
}
for (const x of bats.toSorted((a, b) => Math.abs(b.simulated.slg - b.real.slg) - Math.abs(a.simulated.slg - a.real.slg)).slice(0, 6)) console.log(`   furthest off: ${x.player.name} real ${x.real.avg.toFixed(3)}/${x.real.obp.toFixed(3)}/${x.real.slg.toFixed(3)} simulated ${x.simulated.avg.toFixed(3)}/${x.simulated.obp.toFixed(3)}/${x.simulated.slg.toFixed(3)}`);

const arms = pitchers.map((p) => checkPitcher(p, 2500, rng, fillerTeam(rng, p.id)));
console.log(`${arms.length} pitchers, ERA: average miss ${mean(arms.map((x) => Math.abs(x.real - x.simulated))).toFixed(2)}, bias ${(mean(arms.map((x) => x.simulated)) - mean(arms.map((x) => x.real))).toFixed(2)}, correlation ${correlation(arms.map((x) => x.real), arms.map((x) => x.simulated)).toFixed(3)}`);
for (const x of arms.toSorted((a, b) => Math.abs(b.simulated - b.real) - Math.abs(a.simulated - a.real)).slice(0, 8)) console.log(`   furthest off: ${x.player.name} real ${x.real.toFixed(2)} simulated ${x.simulated.toFixed(2)}`);
