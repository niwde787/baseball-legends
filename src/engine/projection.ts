import { eraEnvironments } from './data/history';
import { ERA_IDS, ERA_LABELS, leagueRates, ownLeagueRates, type MatchupRates } from './matchup';
import type { EraId, Player } from './types';

export interface SeasonLine { label: string; era: EraId | null; ab: number; h: number; d: number; t: number; hr: number; bb: number; so: number; avg: number; obp: number; slg: number }
const PLATE_APPEARANCES = 650;

export function seasonLine(r: MatchupRates, label: string, era: EraId | null): SeasonLine {
  const pa = PLATE_APPEARANCES;
  const [bb, hbp, so, hr] = [r.bb * pa, r.hbp * pa, r.so * pa, r.hr * pa];
  const other = (pa - bb - hbp - so - hr) * r.hit;
  const h = other + hr;
  const ab = pa - bb - hbp;
  const [d, t] = [other * r.double, other * r.triple];
  return { label, era, ab, h, d, t, hr, bb, so, avg: h / ab, obp: (h + bb + hbp) / pa, slg: (h + d + 2 * t + 3 * hr) / ab };
}

/** A hitter's typical full season in each era, keeping how far he stood above the hitters of his own time. */
export const projectAcrossEras = (player: Player): SeasonLine[] =>
  ERA_IDS.map((era) => seasonLine(leagueRates(eraEnvironments[era], { batter: player }), ERA_LABELS[era], era));

/** The same season against his real league, which should match his career. */
export const ownSeason = (player: Player): SeasonLine => seasonLine(ownLeagueRates(player, 'bat'), 'His own league', null);
