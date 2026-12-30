import { describe, expect, it } from 'vitest';
import { PARK_GROUPS, stadiums } from '../src/engine/data/stadiums';
import { PARK_PHOTOS } from '../src/ui/parkPhotos';

describe('ballparks', () => {
  it('has all 30 parks in use today, the classics and Hiram Bithorn', () => {
    expect(PARK_GROUPS.map((g) => g.parks.length)).toEqual([30, 9, 1]);
  });
  it('lists every park once, in one group and with a photo', () => {
    const names = stadiums.map((s) => s.name).sort();
    expect(new Set(names).size).toBe(names.length);
    expect(PARK_GROUPS.flatMap((g) => g.parks.map((s) => s.name)).sort()).toEqual(names);
    expect(Object.keys(PARK_PHOTOS).sort()).toEqual(names);
  });
  it('has believable numbers for each', () => {
    for (const { name, dimensions: d, walls, factors } of stadiums) {
      for (const n of Object.values(d)) expect(n, name).toBeGreaterThanOrEqual(258);
      expect(Math.max(...Object.values(d)), name).toBeLessThan(490);
      for (const n of Object.values(walls)) expect(n, name).toBeGreaterThanOrEqual(3);
      for (const n of Object.values(factors)) expect(n, name).toBeGreaterThan(0.35);
      expect(factors.single, name).toBeGreaterThan(0.85);
    }
  });
});
