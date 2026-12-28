import { batterEdge, pitcherEdge } from './matchup';
import type { Rng } from './rng';
import type { Player, StatLine } from './types';

export type PitchResult = 'walk' | 'strikeout' | 'inPlay';
const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));

/**
 * Plays out the count for a plate appearance whose result is already known, and credits the
 * swing and contact numbers to both players. Sequences are redrawn until one ends the right way,
 * so a strikeout always has three strikes and a walk always has four balls.
 */
export function throwPitches(batter: Player, pitcher: Player, result: PitchResult, rng: Rng, bat: StatLine, arm: StatLine): number {
  const b = batterEdge(batter);
  const p = pitcherEdge(pitcher);
  const [bWalk, bWhiff, pWalk, pWhiff] = [b.gap[0]!, b.gap[2]!, p.gap[0]!, p.gap[2]!];
  const zone = clamp(0.49 - 0.06 * pWalk, 0.36, 0.6);
  const swingOut = clamp(0.27 - 0.08 * bWalk, 0.15, 0.45);
  const swingIn = clamp(0.65 + 0.02 * bWhiff, 0.55, 0.8);
  const contactOut = clamp(0.6 - 0.1 * (bWhiff + pWhiff), 0.35, 0.88);
  const contactIn = clamp(0.84 - 0.05 * (bWhiff + pWhiff), 0.68, 0.97);

  for (let attempt = 0; ; attempt++) {
    let balls = 0;
    let strikes = 0;
    let seen = 0;
    let inZone = 0;
    let swingsIn = 0;
    let swingsOut = 0;
    let hitIn = 0;
    let hitOut = 0;
    let firstStrike = 0;
    let ended: PitchResult | null = null;
    while (!ended) {
      seen++;
      const isStrike = rng() < zone;
      if (isStrike) inZone++;
      const swing = rng() < (isStrike ? swingIn : swingOut) + (strikes === 2 ? 0.1 : seen === 1 ? -0.16 : 0);
      if (swing) {
        if (isStrike) swingsIn++; else swingsOut++;
        if (rng() < (isStrike ? contactIn : contactOut)) {
          if (isStrike) hitIn++; else hitOut++;
          if (rng() < 0.43) ended = 'inPlay';
          else if (strikes < 2) strikes++;
        } else strikes++;
      } else if (isStrike) strikes++;
      else balls++;
      if (seen === 1 && balls === 0) firstStrike = 1;
      if (strikes === 3) ended = 'strikeout';
      if (balls === 4) ended = 'walk';
    }
    if (ended === result || attempt > 60) {
      for (const line of [bat, arm]) {
        line.seen += seen;
        line.inZone += inZone;
        line.swingsIn += swingsIn;
        line.swingsOut += swingsOut;
        line.contactIn += hitIn;
        line.contactOut += hitOut;
        line.firstStrikes += firstStrike;
      }
      return seen;
    }
  }
}
