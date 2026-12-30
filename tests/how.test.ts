import { describe, expect, it } from 'vitest';
import { players } from '../src/engine/data/players';
import { stadiums } from '../src/engine/data/stadiums';
import { matchupRates, showWork, type Stat } from '../src/engine/matchup';

const bats = players.filter((p) => p.batting);
const arms = players.filter((p) => p.pitching);
const STATS: Stat[] = ['bb', 'hbp', 'so', 'hr', 'hit', 'double', 'triple'];

describe('the "How it works" page', () => {
  it('shows steps that really add up to the chance a game uses', () => {
    for (const [n, batter] of bats.entries()) {
      const pitcher = arms[n % arms.length]!;
      for (const stat of STATS) {
        const { bat, arm, level, total, neutral, final } = showWork(batter, pitcher, stat);
        expect(level + bat.edge * bat.scale + (arm ? arm.edge * arm.scale : 0)).toBeCloseTo(total, 10);
        expect(1 / (1 + Math.exp(-total))).toBeCloseTo(neutral, 10);
        for (const side of arm ? [bat, arm] : [bat]) {
          const { made, tries, league } = side.record;
          const rate = (made + league * side.trust) / (tries + side.trust);
          expect(rate).toBeCloseTo(side.rate, 10);
          if (tries > 0) expect(Math.log(rate / (1 - rate)) - Math.log(league / (1 - league))).toBeCloseTo(side.edge, 10);
        }
        expect(final).toBe(matchupRates(batter, pitcher)[stat]);
        // Without a ballpark nothing comes after the sum, unless the chance hits one of the engine's limits.
        const limited = (stat === 'hr' && neutral > 0.15) || (stat === 'hbp' && (neutral > 0.05 || neutral < 0.0005)) || (stat === 'bb' && neutral > 0.32) || (stat === 'so' && (neutral > 0.58 || neutral < 0.01));
        if (!limited) expect(final).toBeCloseTo(neutral, 8);
      }
    }
  });

  it('applies the ballpark after the sum', () => {
    for (const stadium of stadiums) {
      const { neutral, final } = showWork(bats[0]!, arms[0]!, 'hr', stadium);
      expect(final).toBeCloseTo(Math.min(0.15, neutral * stadium.factors.hr), 10);
    }
  });
});
