export type Position = 'C' | '1B' | '2B' | '3B' | 'SS' | 'OF' | 'DH' | 'P';
export type EraId = 'dead' | '30s' | '50s' | '70s' | '80s' | '90s' | 'modern';
export type Status = 'Hall of Famer' | 'Legend' | 'Active';

/** Career totals. `so` is null where batter strikeouts weren't recorded. */
export interface Batting { g: number; ab: number; r: number; h: number; d: number; t: number; hr: number; rbi: number; bb: number; so: number | null; hbp: number; sf: number; sb: number; pa: number }
/** `outs` is innings pitched x 3, so partial innings stay exact. */
export interface Pitching { g: number; gs: number; w: number; l: number; sv: number; outs: number; h: number; er: number; hr: number; bb: number; so: number; hbp: number; bf: number }

export interface Player {
  id: number;
  name: string;
  positions: readonly Position[];
  status: Status;
  era: EraId;
  /** First and last season. */
  years: readonly number[];
  /** The club he played most of his games for. */
  team: string;
  speed?: number;
  defense?: number;
  batting?: Batting;
  pitching?: Pitching;
}

export interface Stadium {
  name: string;
  factors: { hr: number; triple: number; double: number; single: number };
  dimensions: { left: number; leftCenter: number; center: number; rightCenter: number; right: number };
  /** How tall the wall is in each part of the outfield, in feet. */
  walls: { left: number; leftCenter: number; center: number; rightCenter: number; right: number };
  /** No outfield wall. The dimensions only shape the drawing, and there's no derby here. */
  open?: boolean;
  /** A line of history for the park's own page. */
  note?: string;
  /** Feet above sea level, where it's high enough to matter. */
  elevation?: number;
}

export const FIELD_SLOTS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'] as const;
export const STARTER_SLOTS = ['SP1', 'SP2', 'SP3', 'SP4', 'SP5', 'SP6'] as const;
export const RELIEF_SLOTS = ['RP1', 'RP2', 'RP3', 'RP4', 'RP5', 'CP1'] as const;
export const PITCHER_SLOTS = [...STARTER_SLOTS, ...RELIEF_SLOTS] as const;
export const ALL_SLOTS = [...FIELD_SLOTS, ...PITCHER_SLOTS] as const;
export type FieldSlot = (typeof FIELD_SLOTS)[number];
export type StarterSlot = (typeof STARTER_SLOTS)[number];
export type ReliefSlot = (typeof RELIEF_SLOTS)[number];
export type PitcherSlot = (typeof PITCHER_SLOTS)[number];
export type Slot = (typeof ALL_SLOTS)[number];

/** Rosters hold player ids only, so a team can be saved as plain JSON. */
export type Roster = Partial<Record<Slot, number>>;
export interface Team { name: string; roster: Roster; order: number[]; stadium: string }

export interface StatLine {
  // batting
  pa: number; ab: number; r: number; h: number; d: number; t: number; hr: number; rbi: number; bb: number; so: number; sf: number; dp: number; hbp: number; sb: number; cs: number;
  // pitching
  outs: number; pHits: number; pRuns: number; pEarned: number; pWalks: number; pHitBatters: number; pStrikeouts: number; pHomers: number; pitches: number;
  w: number; l: number; sv: number;
  // plate discipline, credited to both batter and pitcher
  seen: number; inZone: number; swingsIn: number; swingsOut: number; contactIn: number; contactOut: number; firstStrikes: number;
  mvp: number;
}

export type Side = 'away' | 'home';
export type Outcome = 'walk' | 'hitByPitch' | 'strikeout' | 'homer' | 'triple' | 'double' | 'single' | 'error' | 'miscue' | 'out' | 'sacFly' | 'fieldersChoice' | 'doublePlay' | 'bunt';

/** One entry in the play-by-play, with everything needed to redraw the scoreboard at that moment. */
export interface PlayEvent {
  kind: 'play' | 'steal' | 'wild' | 'pitching' | 'inning' | 'final';
  text: string;
  inning: number;
  top: boolean;
  outs: number;
  bases: (number | null)[];
  score: { away: number; home: number };
  outcome?: Outcome;
  /** The fielders were charged with an error, whatever else happened. */
  error?: boolean;
  batterId?: number;
  pitcherId?: number;
  pitches?: number;
  runs?: number;
}

export interface TeamResult {
  name: string;
  order: number[];
  /** Pitchers in order of appearance. */
  pitchers: number[];
  line: number[];
  runs: number;
  hits: number;
  errors: number;
  stats: Record<number, StatLine>;
}

export interface GameResult {
  seed: number;
  stadium: string;
  away: TeamResult;
  home: TeamResult;
  winner: Side;
  walkOff: boolean;
  innings: number;
  winningPitcher: number;
  losingPitcher: number;
  savePitcher: number | null;
  mvp: { side: Side; playerId: number };
  events: PlayEvent[];
}
