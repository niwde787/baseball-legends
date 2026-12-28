import { RUNS_LEFT as MEASURED } from './data/runs';
import type { PlayEvent, Side } from './types';

export const MOST_RUNS = 10;

// The table is rounded, so each row is scaled to add up to exactly one.
const RUNS_LEFT = MEASURED.map((row) => { const total = row.reduce((a, b) => a + b, 0); return row.map((p) => p / total); });

/** Numbers the 24 base and out situations. */
export const situation = (bases: readonly unknown[], outs: number): number => outs * 8 + bases.reduce<number>((sum, on, i) => sum + (on ? 1 << i : 0), 0);

const EMPTY = 0;
const EXTRAS = 2; // the automatic runner on second
const WIDEST = 15;
const clamp = (lead: number) => Math.max(-WIDEST, Math.min(WIDEST, lead)) + WIDEST;

/**
 * The home team's chance of winning, between two average teams, by home lead when a half inning starts.
 * Worked backwards from the last inning, so nothing here is a guess about late-game pressure.
 */
function build(): { top: number[][]; bottom: number[][] } {
  const leads = Array.from({ length: WIDEST * 2 + 1 }, (_, i) => i - WIDEST);
  // Two average teams are even in extra innings. The home side bats last with the same runner on second.
  const top: number[][] = [];
  const bottom: number[][] = [];
  const at = (row: number[], lead: number) => row[clamp(lead)]!;
  const lastHalf = (start: number, tie: number) => leads.map((lead) => (lead > 0 ? 1 : RUNS_LEFT[start]!.reduce((sum, p, runs) => sum + p * (lead + runs > 0 ? 1 : lead + runs === 0 ? tie : 0), 0)));
  // An extra inning can end level and start again, so find the chance that repeats itself.
  let tie = 0.5;
  for (let i = 0; i < 40; i++) { const half = lastHalf(EXTRAS, tie); tie = RUNS_LEFT[EXTRAS]!.reduce((sum, p, runs) => sum + p * at(half, -runs), 0); }
  bottom[10] = lastHalf(EXTRAS, tie);
  top[10] = leads.map((lead) => RUNS_LEFT[EXTRAS]!.reduce((sum, p, runs) => sum + p * at(bottom[10]!, lead - runs), 0));
  bottom[9] = lastHalf(EMPTY, tie);
  for (let inning = 9; inning >= 1; inning--) {
    if (inning < 9) bottom[inning] = leads.map((lead) => RUNS_LEFT[EMPTY]!.reduce((sum, p, runs) => sum + p * at(top[inning + 1]!, lead + runs), 0));
    top[inning] = leads.map((lead) => RUNS_LEFT[EMPTY]!.reduce((sum, p, runs) => sum + p * at(bottom[inning]!, lead - runs), 0));
  }
  return { top, bottom };
}
let table: ReturnType<typeof build> | undefined;

/** The home team's chance of winning right after this event, if the two teams were average. */
export const homeWinChance = (event: PlayEvent): number => Math.min(1, chance(event));

function chance(event: PlayEvent): number {
  table ??= build();
  const { top, bottom } = table;
  const lead = event.score.home - event.score.away;
  const inning = Math.min(10, event.inning);
  const next = Math.min(10, event.inning + 1);
  if (event.kind === 'final') return lead > 0 ? 1 : 0;
  if (event.top) {
    if (event.outs >= 3) return inning >= 9 && lead > 0 ? 1 : bottom[inning]![clamp(lead)]!;
    return RUNS_LEFT[situation(event.bases, event.outs)]!.reduce((sum, p, runs) => sum + p * bottom[inning]![clamp(lead - runs)]!, 0);
  }
  if (inning >= 9 && lead > 0) return 1;
  const after = (l: number) => (inning >= 9 && l !== 0 ? (l > 0 ? 1 : 0) : top[inning >= 9 ? 10 : next]![clamp(l)]!);
  if (event.outs >= 3) return after(lead);
  return RUNS_LEFT[situation(event.bases, event.outs)]!.reduce((sum, p, runs) => sum + p * after(lead + runs), 0);
}

export interface ScoringPlay {
  event: PlayEvent;
  /** Where it falls in the game's events. */
  index: number;
  side: Side;
  /** How far it moved the scoring team's chance of winning, 0 to 1. */
  swing: number;
}

/** Every play that brought a run home, in the order they happened. */
export function scoringPlays(events: readonly PlayEvent[]): ScoringPlay[] {
  return events.flatMap((event, index) => {
    if (!event.runs || index === 0) return [];
    const change = homeWinChance(event) - homeWinChance(events[index - 1]!);
    return [{ event, index, side: event.top ? 'away' : 'home', swing: Math.max(0, event.top ? -change : change) } satisfies ScoringPlay];
  });
}

export const byImpact = (plays: readonly ScoringPlay[]): ScoringPlay[] => plays.toSorted((a, b) => b.swing - a.swing || a.index - b.index);
