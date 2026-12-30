import { describe, expect, it } from 'vitest';
import { getStadium, PARK_GROUPS, stadiums } from '../src/engine/data/stadiums';
import { createRng } from '../src/engine/rng';
import { createSeason } from '../src/engine/season';
import { emptyTeam, fillTeam } from '../src/engine/teams';
import { PARK_PHOTOS } from '../src/ui/parkPhotos';

describe('ballparks', () => {
  it('has all 30 parks in use today, the classics, every Polo Grounds and Hiram Bithorn', () => {
    expect(PARK_GROUPS.map((g) => g.parks.length)).toEqual([30, 8, 5, 1]);
  });
  it('lists every park once, in one group and with a photo', () => {
    const names = stadiums.map((s) => s.name).sort();
    expect(new Set(names).size).toBe(names.length);
    expect(PARK_GROUPS.flatMap((g) => g.parks.map((s) => s.name)).sort()).toEqual(names);
    expect(Object.keys(PARK_PHOTOS).sort()).toEqual(names);
  });
  it('has believable numbers for each', () => {
    for (const { name, dimensions: d, walls, factors, open } of stadiums) {
      for (const n of Object.values(d)) expect(n, name).toBeGreaterThanOrEqual(258);
      expect(Math.max(...Object.values(d)), name).toBeLessThanOrEqual(500);
      for (const n of Object.values(walls)) expect(n, name).toBeGreaterThanOrEqual(open ? 0 : 3);
      for (const n of Object.values(factors)) expect(n, name).toBeGreaterThan(0.35);
      expect(factors.single, name).toBeGreaterThan(0.85);
    }
  });
  it('still knows the Polo Grounds by the name older saves use', () => {
    expect(getStadium('Polo Grounds').name).toBe('Polo Grounds IV (1923–63)');
  });
  it('never puts two versions of the Polo Grounds in one league', () => {
    const rng = createRng(8);
    for (const home of ['Fenway Park', 'Polo Grounds III (1891–1911)']) for (let i = 0; i < 25; i++) {
      const { teams } = createSeason(fillTeam(emptyTeam('Home', home), { rng, style: 'random' }), rng);
      expect(teams).toHaveLength(10);
      expect(teams.every((t) => t.stadium)).toBe(true);
      expect(teams.filter((t) => t.stadium.startsWith('Polo Grounds')).length).toBeLessThanOrEqual(1);
    }
  });
});
