import type { EraId, Player, Stadium } from './types';

/**
 * League environment for each era, per plate appearance.
 * `spread` is how much of a player's edge over his own league would survive against modern competition.
 * Talent was less even in older leagues, so stars stood further above the pack.
 */
export interface EraBaseline { label: string; bb: number; so: number; hr: number; babip: number; triples: number; spread: number }

export const ERAS: Record<EraId, EraBaseline> = {
  dead: { label: 'Dead-ball era', bb: 0.08, so: 0.1, hr: 0.008, babip: 0.285, triples: 1.9, spread: 0.64 },
  '30s': { label: '1920s to 1940s', bb: 0.09, so: 0.08, hr: 0.015, babip: 0.29, triples: 1.5, spread: 0.67 },
  '50s': { label: '1950s and 1960s', bb: 0.09, so: 0.11, hr: 0.025, babip: 0.28, triples: 1.2, spread: 0.84 },
  '70s': { label: '1970s', bb: 0.08, so: 0.13, hr: 0.02, babip: 0.28, triples: 1.1, spread: 0.92 },
  '80s': { label: '1980s', bb: 0.08, so: 0.14, hr: 0.02, babip: 0.29, triples: 1.05, spread: 0.92 },
  '90s': { label: '1990s', bb: 0.09, so: 0.16, hr: 0.03, babip: 0.295, triples: 1, spread: 0.96 },
  modern: { label: 'Modern', bb: 0.085, so: 0.23, hr: 0.035, babip: 0.3, triples: 0.9, spread: 1 },
};
export const ERA_IDS = Object.keys(ERAS) as EraId[];

const logit = (p: number) => Math.log(p / (1 - p));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));

/** How far a player sits above or below his own league, in log-odds. */
export interface Edge { bb: number; so: number; hr: number; hit: number }

const batterEdges = new Map<number, Edge>();
const pitcherEdges = new Map<number, Edge>();

export function batterEdge(player: Player): Edge {
  const cached = batterEdges.get(player.id);
  if (cached) return cached;
  const b = player.batting;
  if (!b) throw new Error(`${player.name} has no batting stats`);
  const era = ERAS[player.era];
  const pa = b.ab + b.bb;
  const babip = (b.avg * b.ab - b.hr) / (b.ab - b.so - b.hr);
  const edge: Edge = {
    bb: era.spread * (logit(b.bb / pa) - logit(era.bb)),
    so: era.spread * (logit(b.so / pa) - logit(era.so)),
    hr: era.spread * (logit(b.hr / pa) - logit(era.hr)),
    hit: era.spread * 0.85 * (logit(babip) - logit(era.babip)),
  };
  batterEdges.set(player.id, edge);
  return edge;
}

export function pitcherEdge(player: Player): Edge {
  const cached = pitcherEdges.get(player.id);
  if (cached) return cached;
  const p = player.pitching;
  if (!p) throw new Error(`${player.name} has no pitching stats`);
  const era = ERAS[player.era];
  const faced = p.outs + p.h + p.bb;
  const leagueHits = era.hr + era.babip * (1 - era.bb - era.so - era.hr);
  // Homers allowed aren't in the data, so they're estimated from how hard he was to hit.
  const hits = logit(p.h / faced) - logit(leagueHits);
  const homers = era.hr * faced * 0.85;
  const babip = (p.h - homers) / (faced - p.bb - p.so - homers);
  const edge: Edge = {
    bb: era.spread * (logit(p.bb / faced) - logit(era.bb)),
    so: era.spread * (logit(p.so / faced) - logit(era.so)),
    hr: era.spread * 0.8 * hits,
    // Pitchers control hits on balls in play far less than batters do.
    hit: era.spread * 0.4 * (logit(babip) - logit(era.babip)),
  };
  pitcherEdges.set(player.id, edge);
  return edge;
}

export interface MatchupContext {
  stadium?: Stadium;
  /** Average fielding rating (1 to 10) of the team in the field. */
  defense?: number;
  /** 0 = fresh, 1 = past his limit, 2 = well past it. */
  fatigue?: 0 | 1 | 2;
}

export interface MatchupRates { bb: number; so: number; hr: number; hit: number; double: number; triple: number }

const FATIGUE = [
  { bb: 0, so: 0, hr: 1, hit: 0 },
  { bb: 0.08, so: -0.08, hr: 1.15, hit: 0.05 },
  { bb: 0.18, so: -0.16, hr: 1.3, hit: 0.1 },
] as const;

export const AVERAGE_DEFENSE = 7;
/** The hitters here stand a touch further above their leagues than the pitchers do. This keeps scoring at real-life levels. */
const TALENT_OFFSET = 0.045;

/**
 * Chances for one plate appearance.
 *
 * Each player is measured against his own league, then both edges are applied to the midpoint of
 * the two leagues. A 1920s hitter facing a modern pitcher is no longer punished for having played
 * when strikeouts were rare, and the same goes the other way.
 *
 * `bb`, `so` and `hr` are per plate appearance. `hit` is per ball in play. `double` and `triple`
 * are shares of the non-homer hits.
 */
export function matchupRates(batter: Player, pitcher: Player, context: MatchupContext = {}): MatchupRates {
  return ratesFor(batter, batter.era, pitcher.era, pitcherEdge(pitcher), context);
}

/** The same batter against an exactly average pitcher from the given era. */
export function neutralRates(batter: Player, eraId: EraId): MatchupRates {
  return ratesFor(batter, eraId, eraId, { bb: 0, so: 0, hr: 0, hit: 0 }, {});
}

function ratesFor(batter: Player, eraA: EraId, eraB: EraId, against: Edge, context: MatchupContext): MatchupRates {
  const a = ERAS[eraA];
  const b = ERAS[eraB];
  const bat = batterEdge(batter);
  const tired = FATIGUE[context.fatigue ?? 0];
  const park = context.stadium?.factors ?? { hr: 1, triple: 1, double: 1, single: 1 };
  // Moving up to tougher competition shrinks an edge. Staying in his own era leaves it exactly as it was.
  const level = 2 / (a.spread + b.spread);
  const mid = (key: 'bb' | 'so' | 'hr' | 'babip') => (logit(a[key]) + logit(b[key])) / 2;

  const bb = clamp(sigmoid(mid('bb') + level * (bat.bb + against.bb) + tired.bb), 0.01, 0.3);
  const so = clamp(sigmoid(mid('so') + level * (bat.so + against.so) + tired.so), 0.01, 0.55);
  const hr = clamp(sigmoid(mid('hr') + level * (bat.hr + against.hr) - TALENT_OFFSET) * tired.hr * park.hr, 0.001, 0.14);

  const speed = batter.speed ?? 5;
  const power = clamp(level * bat.hr, -1.2, 1.4);
  const rawTriple = 0.0042 * speed * ((a.triples + b.triples) / 2) * park.triple;
  const rawDouble = (0.215 + 0.035 * power) * park.double;
  const rawSingle = Math.max(0.3, 1 - 0.0042 * speed - 0.215 - 0.035 * power) * park.single;
  const parkHits = rawSingle + rawDouble + rawTriple;
  const glove = ((context.defense ?? AVERAGE_DEFENSE) - AVERAGE_DEFENSE) * 0.035;
  const hit = clamp(sigmoid(mid('babip') + level * (bat.hit + against.hit) + tired.hit - glove - TALENT_OFFSET) * (0.5 + 0.5 * parkHits), 0.15, 0.45);

  return { bb, so, hr, hit, double: rawDouble / parkHits, triple: rawTriple / parkHits };
}

/** Rough run value of one plate appearance (linear weights), used to rate and rank players. */
export function runValue(r: MatchupRates): number {
  const hits = Math.max(0, 1 - r.bb - r.so - r.hr) * r.hit;
  const outs = 1 - r.bb - r.hr - hits;
  return 0.32 * r.bb + 1.4 * r.hr + hits * (0.47 + 0.3 * r.double + 0.58 * r.triple) - 0.27 * outs;
}

/** Run value of facing this pitcher with an average modern bat. Lower is better. */
export function pitcherRunValue(player: Player): number {
  const e = pitcherEdge(player);
  const m = ERAS.modern;
  return runValue({
    bb: sigmoid(logit(m.bb) + e.bb), so: sigmoid(logit(m.so) + e.so), hr: sigmoid(logit(m.hr) + e.hr),
    hit: sigmoid(logit(m.babip) + e.hit), double: 0.22, triple: 0.025,
  });
}
