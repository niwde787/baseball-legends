import { describe, expect, it } from 'vitest';
import { stadiums, getStadium } from '../src/engine/data/stadiums';
import { derbyPool, homer } from '../src/engine/derby';
import { crossing, fly, wall } from '../src/engine/flight';
import { createRng } from '../src/engine/rng';

describe('ball flight', () => {
  it('lands near two measured home runs', () => {
    // Statcast: 107.3 mph at 26.1 degrees went 470 feet and peaked at 96. 108.6 at 30 went 406 and peaked at 110.
    const [a, b] = [fly({ exitVelocity: 107.3, launchAngle: 26.1, spray: 0 }), fly({ exitVelocity: 108.6, launchAngle: 30, spray: 0 })];
    expect(Math.abs(a.distance - 470)).toBeLessThan(45);
    expect(Math.abs(b.distance - 406)).toBeLessThan(45);
    expect(Math.abs(a.height - 96)).toBeLessThan(10);
    expect(Math.abs(b.height - 110)).toBeLessThan(10);
  });
  it('carries farther in Denver and with more speed', () => {
    const at = (exitVelocity: number, elevation = 0) => fly({ exitVelocity, launchAngle: 28, spray: 0 }, elevation).distance;
    expect(at(105, 5200) - at(105)).toBeGreaterThan(15);
    expect(at(110)).toBeGreaterThan(at(100) + 30);
  });
  it('puts the wall where the park says it is', () => {
    for (const s of stadiums) {
      const w = wall(s);
      expect(w[0]!.distance).toBeCloseTo(s.dimensions.left);
      expect(w[28]!.distance).toBeCloseTo(s.dimensions.center);
      expect(w.at(-1)!.distance).toBeCloseTo(s.dimensions.right);
      // It sweeps from one pole to the other without doubling back.
      expect(w.every((p, i) => i === 0 || p.angle > w[i - 1]!.angle), s.name).toBe(true);
    }
    expect(wall(getStadium('Fenway Park'))[0]!.height).toBe(37);
  });
  it('only counts homers that clear the wall in fair ground', () => {
    const rng = createRng(3);
    for (const s of stadiums.filter((p) => !p.open)) for (let i = 0; i < 60; i++) {
      const h = homer(derbyPool[i % derbyPool.length]!, s, rng);
      const c = crossing(fly(h, s.elevation), s)!;
      expect(c.over).toBeGreaterThan(0);
      expect(h.distance).toBeGreaterThan(h.wall.distance);
      expect(h.distance).toBeLessThan(530);
    }
  });
});
