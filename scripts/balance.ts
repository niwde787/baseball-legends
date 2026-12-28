// Prints how realistic and how fair the engine is. Run with: npm run balance
import { auditChecks, emptyAudit, runAudit } from '../src/engine/audit';
import { stadiums } from '../src/engine/data/stadiums';
import { ERAS, ERA_IDS } from '../src/engine/matchup';
import { emptyOdds, runOdds } from '../src/engine/odds';
import { createRng } from '../src/engine/rng';
import { emptyTeam, fillTeam, PRESETS } from '../src/engine/teams';
import { simulateGame } from '../src/engine/game';

const rng = createRng(2026);
console.time('audit');
for (const c of auditChecks(runAudit(emptyAudit(), 6000, rng))) {
  const f = (x: number) => (c.percent ? `${(x * 100).toFixed(c.digits)}%` : x.toFixed(c.digits));
  console.log(`${c.value >= c.low && c.value <= c.high ? 'ok ' : 'OUT'} ${c.label.padEnd(26)} ${f(c.value).padStart(7)}   (${f(c.low)} to ${f(c.high)})`);
}
console.timeEnd('audit');

const park = "Sportsman's Park";
console.log('\nRandom teams, winning percentage against random modern teams');
for (const era of ERA_IDS) {
  let wins = 0;
  const n = 3000;
  for (let i = 0; i < n; i++) {
    const a = fillTeam(emptyTeam('A', park), { rng, style: 'random', eras: [era] });
    const b = fillTeam(emptyTeam('B', park), { rng, style: 'random', eras: ['modern'] });
    const swap = i % 2 === 0;
    const g = swap ? simulateGame(a, b, { seed: i, record: false }) : simulateGame(b, a, { seed: i, record: false });
    if ((g.winner === 'away') === swap) wins++;
  }
  console.log(`  ${ERAS[era].label.padEnd(18)} ${((wins / n) * 100).toFixed(1)}%`);
}

console.log('\nBest team from each era, best-of-7 (row beats column)');
const best = PRESETS.map((p) => fillTeam(emptyTeam(p.label, stadiums.find((s) => s.name === park)!.name), { rng, style: 'best', eras: p.eras }));
for (const a of best) console.log(a.name.padEnd(12), best.map((b) => (a === b ? '   - ' : `${((runOdds(emptyOdds(), a, b, 7, 600, rng).wins[0] / 600) * 100).toFixed(0).padStart(3)}% `)).join(' '));
