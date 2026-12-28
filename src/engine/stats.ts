import type { Batting, Pitching, StatLine } from './types';

export const emptyLine = (): StatLine => ({
  pa: 0, ab: 0, r: 0, h: 0, d: 0, t: 0, hr: 0, rbi: 0, bb: 0, so: 0, sf: 0, dp: 0, hbp: 0, sb: 0, cs: 0,
  outs: 0, pHits: 0, pRuns: 0, pEarned: 0, pWalks: 0, pHitBatters: 0, pStrikeouts: 0, pHomers: 0, pitches: 0, w: 0, l: 0, sv: 0,
  seen: 0, inZone: 0, swingsIn: 0, swingsOut: 0, contactIn: 0, contactOut: 0, firstStrikes: 0, mvp: 0,
});

export function addLine(target: StatLine, source: StatLine): StatLine {
  for (const key of Object.keys(source) as (keyof StatLine)[]) target[key] += source[key];
  return target;
}

const ratio = (a: number, b: number) => (b > 0 ? a / b : 0);
export const average = (s: StatLine) => ratio(s.h, s.ab);
export const onBase = (s: StatLine) => ratio(s.h + s.bb + s.hbp, s.ab + s.bb + s.hbp + s.sf);
export const slugging = (s: StatLine) => ratio(s.h + s.d + 2 * s.t + 3 * s.hr, s.ab);
export const ops = (s: StatLine) => onBase(s) + slugging(s);
/** `null` when a pitcher hasn't recorded an out, because his ERA isn't defined yet. */
export const earnedRunAverage = (s: StatLine): number | null => (s.outs > 0 ? (s.pEarned * 27) / s.outs : null);
export const whip = (s: StatLine): number | null => (s.outs > 0 ? ((s.pHits + s.pWalks) * 3) / s.outs : null);

export const formatInnings = (outs: number) => `${Math.floor(outs / 3)}.${outs % 3}`;
/** Batting-average style: .312, or 1.024 above one. */
export const formatRate = (x: number) => x.toFixed(3).replace(/^0/, '');
export const formatEra = (x: number | null) => (x === null ? '-' : x.toFixed(2));

export function battingSummary(s: StatLine): string {
  const parts = [`${s.h}-for-${s.ab}`];
  if (s.hr) parts.push(s.hr > 1 ? `${s.hr} HR` : 'HR');
  if (s.t) parts.push(s.t > 1 ? `${s.t} 3B` : '3B');
  if (s.d) parts.push(s.d > 1 ? `${s.d} 2B` : '2B');
  if (s.rbi) parts.push(`${s.rbi} RBI`);
  if (s.bb) parts.push(s.bb > 1 ? `${s.bb} BB` : 'BB');
  if (s.sb) parts.push(s.sb > 1 ? `${s.sb} SB` : 'SB');
  return parts.join(', ');
}

export function pitchingSummary(s: StatLine): string {
  return `${formatInnings(s.outs)} IP, ${s.pHits} H, ${s.pEarned} ER, ${s.pStrikeouts} K`;
}

/** Whichever side of the ball he did more on. Two-way players get both. */
export function lineSummary(s: StatLine): string {
  if (s.outs > 0 && s.pa > 0) return `${pitchingSummary(s)}; ${battingSummary(s)}`;
  return s.outs > 0 ? pitchingSummary(s) : battingSummary(s);
}

export const careerAverage = (b: Batting) => b.h / b.ab;
export const careerOnBase = (b: Batting) => (b.h + b.bb + b.hbp) / (b.ab + b.bb + b.hbp + b.sf);
export const careerSlugging = (b: Batting) => (b.h + b.d + 2 * b.t + 3 * b.hr) / b.ab;
export const careerEra = (p: Pitching) => (p.er * 27) / p.outs;
