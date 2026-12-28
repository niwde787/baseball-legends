import { ERA_IDS, ERAS, neutralRates } from './matchup';
import type { EraId, Player } from './types';

export interface SeasonLine { era: EraId; label: string; ab: number; h: number; d: number; t: number; hr: number; r: number; rbi: number; bb: number; so: number; avg: number; ops: number }
const PLATE_APPEARANCES = 650;

/**
 * What a hitter's typical full season would look like in each era.
 * These are exact expected values, so there's nothing to simulate and the answer never wobbles.
 */
export function projectAcrossEras(player: Player): SeasonLine[] {
  return ERA_IDS.map((era) => {
    const r = neutralRates(player, era);
    const bb = r.bb * PLATE_APPEARANCES;
    const so = r.so * PLATE_APPEARANCES;
    const hr = r.hr * PLATE_APPEARANCES;
    const other = (PLATE_APPEARANCES - bb - so - hr) * r.hit;
    const h = other + hr;
    const ab = PLATE_APPEARANCES - bb;
    const d = other * r.double;
    const t = other * r.triple;
    const slg = (h + d + 2 * t + 3 * hr) / ab;
    return {
      era, label: ERAS[era].label, ab, h, d, t, hr, bb, so,
      r: hr + (other + bb) * 0.33, rbi: hr * 1.6 + other * 0.27 + bb * 0.02, avg: h / ab, ops: (h + bb) / PLATE_APPEARANCES + slg,
    };
  });
}
