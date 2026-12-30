import { contexts, eraEnvironments } from './data/history';
import { HOLD } from './data/hold';
import type { EraId, Player, Stadium } from './types';

/**
 * Seven rates describe a league: walks, hit by pitch, strikeouts and homers per plate appearance,
 * hits per ball in play, then doubles and triples per non-homer hit.
 */
type Seven = readonly number[];
const [BB, HBP, SO, HR, HIT, DOUBLE, TRIPLE] = [0, 1, 2, 3, 4, 5, 6] as const;

export interface Environment {
  lg: Seven;
  /** How spread out talent was compared with today, for hitters and for pitchers. */
  sd: Seven;
  sdArm: Seven;
  /** Errors per ball in play, and double plays per runner reaching first. */
  err: number;
  dp: number;
  /** Real runs per team per game. */
  runs: number;
  /** Sacrifice bunts per plate appearance. */
  bunt: number;
  /** Steal tries per time on first, and the share that worked. */
  steal: readonly number[];
  /** Runners thrown out on the bases, other than stealing, per runner who reached. */
  runOut: number;
  /** Wild pitches, passed balls and balks per batter. */
  wild: number;
}
/** What the leagues he played in were like between hits. */
type Moves = Pick<Environment, 'err' | 'dp' | 'bunt' | 'steal' | 'runOut' | 'wild'>;
export interface PlayerContext {
  /** The average hitter in the leagues and years he played, and how often he himself bunted. `so` is his known strikeouts, those plate appearances, and the league rate over them. */
  bat?: Moves & { lg: Seven; sd: Seven; so: Seven; cs: Seven };
  /** `cmp` is what the average pitcher allowed, and `wild` is his own. `lg` is what hitters did, once pitchers' own at-bats are left out. */
  arm?: Moves & { cmp: Seven; lg: Seven; sd: Seven };
}

export const ERA_LABELS: Record<EraId, string> = {
  dead: 'Before 1920', '30s': '1920 to 1945', '50s': '1946 to 1969', '70s': '1970s', '80s': '1980s', '90s': '1990 to 2005', modern: '2006 to today',
};
export const ERA_IDS = Object.keys(ERA_LABELS) as EraId[];

const logit = (p: number) => Math.log(p / (1 - p));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));

/** What he did, how many chances he had, and what an average player did in the same leagues. */
export interface OnRecord { made: number; tries: number; league: number }
/** A player's gap from his own league in log-odds, before any adjustment. */
interface Edge extends Moves { gap: Seven; sd: Seven; lg: Seven; /** How much better he pitched with men on base. */ hold: number; record?: readonly OnRecord[] }

// Every rate is nudged toward league average, as if he had a few more ordinary games on his record.
// It doesn't touch a full career. It matters for someone with only a few hundred recorded at-bats.
export const BAT_TRUST = [40, 80, 20, 55, 250, 80, 80] as const;
export const ARM_TRUST: readonly number[] = [60, 200, 25, 400, 900];
const gapFrom = (made: number, tries: number, league: number, trust: number) => logit((made + league * trust) / (tries + trust)) - logit(league);

const moves = ({ err, dp, bunt, steal, runOut, wild }: Moves): Moves => ({ err, dp, bunt, steal, runOut, wild });

const batEdges = new Map<number, Edge>();
const armEdges = new Map<number, Edge>();

export function batterEdge(player: Player): Edge {
  const cached = batEdges.get(player.id);
  if (cached) return cached;
  const b = player.batting;
  const c = contexts[player.id]?.bat;
  if (!b || !c) throw new Error(`${player.name} has no batting record`);
  const [knownSo, knownPa, leagueSo] = c.so as [number, number, number];
  // Batter strikeouts weren't kept in some leagues. With nothing on record, he's treated as average.
  const soGap = knownPa > 0 ? gapFrom(knownSo, knownPa, leagueSo, BAT_TRUST[SO]) : 0;
  const soRate = b.so !== null ? b.so / b.pa : sigmoid(logit(c.lg[SO]!) + soGap);
  const inPlay = b.ab - soRate * b.pa - b.hr + b.sf;
  const other = b.h - b.hr;
  const tries = [b.pa, b.pa, 0, b.pa, inPlay, other, other];
  const made = [b.bb, b.hbp, 0, b.hr, other, b.d, b.t];
  const record = c.lg.map((league, i): OnRecord => (i === SO ? { made: knownSo, tries: knownPa, league: knownPa > 0 ? leagueSo : league } : { made: made[i]!, tries: tries[i]!, league }));
  const gap = record.map((r, i) => (i === SO ? soGap : gapFrom(r.made, r.tries, r.league, BAT_TRUST[i]!)));
  const edge = { ...moves(c), gap, sd: c.sd, lg: c.lg, hold: 0, record };
  batEdges.set(player.id, edge);
  return edge;
}

export function pitcherEdge(player: Player): Edge {
  const cached = armEdges.get(player.id);
  if (cached) return cached;
  const p = player.pitching;
  const c = contexts[player.id]?.arm;
  if (!p || !c) throw new Error(`${player.name} has no pitching record`);
  const inPlay = p.bf - p.bb - p.hbp - p.so - p.hr;
  const pairs = [[p.bb, p.bf], [p.hbp, p.bf], [p.so, p.bf], [p.hr, p.bf], [p.h - p.hr, inPlay]] as const;
  const record = pairs.map(([made, tries], i): OnRecord => ({ made, tries, league: c.cmp[i]! }));
  const gap = [...record.map((r, i) => gapFrom(r.made, r.tries, r.league, ARM_TRUST[i]!)), 0, 0];
  const edge = { ...moves(c), gap, sd: c.sd, lg: c.lg, hold: HOLD[player.id] ?? 0, record };
  armEdges.set(player.id, edge);
  return edge;
}

export interface MatchupContext {
  stadium?: Stadium;
  /** Average fielding rating (1 to 10) of the team in the field. */
  defense?: number;
  /** 0 = fresh, 1 = past his limit, 2 = well past it. */
  fatigue?: 0 | 1 | 2;
  /** Whether anyone is on base. Leave it out for his overall chances. */
  menOn?: boolean;
}

/**
 * `bb`, `hbp`, `so` and `hr` are per plate appearance. `hit` and `error` are per ball in play that isn't a homer.
 * `double` and `triple` are shares of the non-homer hits. `doublePlay` scales the chance of two on a grounder.
 * `bunt` is sacrifices per plate appearance, `runOut` is outs on the bases per runner, and `wild` is pitches that get away per batter.
 */
export interface MatchupRates { bb: number; hbp: number; so: number; hr: number; hit: number; double: number; triple: number; error: number; doublePlay: number; bunt: number; runOut: number; wild: number }

export const FATIGUE = [
  { bb: 0, so: 0, hr: 1, hit: 0 },
  { bb: 0.08, so: -0.08, hr: 1.15, hit: 0.05 },
  { bb: 0.18, so: -0.16, hr: 1.3, hit: 0.1 },
] as const;
export const AVERAGE_DEFENSE = 7;
const TODAY_DP = 0.0782;
const TODAY_IN_PLAY = 0.676;
/**
 * Some pitchers gave up fewer runs than their hits, walks and homers suggest, because they were at their best with men
 * on base. `hold` moves some of his good results there and takes the same amount away with the bases empty, so his
 * overall numbers don't change.
 */
export const MEN_ON_SHARE = 0.44;

/** An average player from a given league. */
const averageBat = (e: Environment): Edge => ({ ...moves(e), gap: [0, 0, 0, 0, 0, 0, 0], sd: e.sd, lg: e.lg, hold: 0 });
const averageArm = (e: Environment): Edge => ({ ...moves(e), gap: [0, 0, 0, 0, 0, 0, 0], sd: e.sdArm, lg: e.lg, hold: 0 });

/**
 * Chances for one plate appearance.
 *
 * Both players are measured against their own leagues, then meet halfway between the two. If they're from the
 * same years, each brings exactly the edge he really had. If they aren't, each edge is converted to the talent
 * spread of the meeting point: standing three times above a league counts for more when that was harder to do.
 */
export function matchupRates(batter: Player, pitcher: Player, context: MatchupContext = {}): MatchupRates {
  return combine(batterEdge(batter), eraEnvironments[batter.era], pitcherEdge(pitcher), eraEnvironments[pitcher.era], context);
}

/** A batter against an average pitcher, a pitcher against an average batter, or two average players. */
export function leagueRates(e: Environment, players: { batter?: Player; pitcher?: Player } = {}, context: MatchupContext = {}): MatchupRates {
  const { batter, pitcher } = players;
  const own = batter ? eraEnvironments[batter.era] : e;
  const his = pitcher ? eraEnvironments[pitcher.era] : e;
  return combine(batter ? batterEdge(batter) : averageBat(e), own, pitcher ? pitcherEdge(pitcher) : averageArm(e), his, context, e);
}

/** What a player did against his own league, with nothing converted. Checks that the engine gives his real numbers back. */
export function ownLeagueRates(player: Player, side: 'bat' | 'arm'): MatchupRates {
  const edge = side === 'bat' ? batterEdge(player) : pitcherEdge(player);
  const sd = [...edge.sd, 1, 1];
  const league: Environment = { ...moves(edge), lg: edge.lg, sd, sdArm: sd, runs: 0 };
  return combine(side === 'bat' ? edge : averageBat(league), league, side === 'arm' ? edge : averageArm(league), league, {}, league);
}

/** The sum behind one rate: where the two leagues meet, then each player's edge and how much of it carries over. */
function weigh(i: number, bat: Edge, batEra: Environment, arm: Edge, armEra: Environment, meeting?: Environment) {
  const level = meeting ? logit(meeting.lg[i]!) : (logit(bat.lg[i]!) + logit(arm.lg[i]!)) / 2;
  const batSpread = meeting ? meeting.sd[i]! : (bat.sd[i]! + armEra.sd[i]!) / 2;
  const armSpread = i > HIT ? 1 : meeting ? meeting.sdArm[i]! : (arm.sd[i]! + batEra.sdArm[i]!) / 2;
  const [batScale, armScale] = [batSpread / bat.sd[i]!, armSpread / (arm.sd[i] ?? 1)];
  return { level, batScale, armScale, total: level + bat.gap[i]! * batScale + arm.gap[i]! * armScale };
}

/** How often this pitcher lets one get away, per batter. */
export const wildness = (pitcher: Player): number => pitcherEdge(pitcher).wild;

export type Stat = 'bb' | 'hbp' | 'so' | 'hr' | 'hit' | 'double' | 'triple';
/** One player's side of the sum. `rate` is his record with the average chances added. */
export interface Working { record: OnRecord; trust: number; rate: number; edge: number; scale: number; spread: number; league: number }
/** Every number behind one rate, in the order the engine works it out. `neutral` is before the ballpark, `final` after. */
export interface Work { bat: Working; arm: Working | null; level: number; total: number; neutral: number; final: number }

/** Shows the sums behind `matchupRates` with two fresh players and average gloves, for the "How it works" page. */
export function showWork(batter: Player, pitcher: Player, stat: Stat, stadium?: Stadium): Work {
  const i = { bb: BB, hbp: HBP, so: SO, hr: HR, hit: HIT, double: DOUBLE, triple: TRIPLE }[stat];
  const [bat, arm] = [batterEdge(batter), pitcherEdge(pitcher)];
  const { level, batScale, armScale, total } = weigh(i, bat, eraEnvironments[batter.era], arm, eraEnvironments[pitcher.era]);
  const side = (edge: Edge, trust: number, scale: number): Working => {
    const record = edge.record![i]!;
    return { record, trust, rate: (record.made + record.league * trust) / (record.tries + trust), edge: edge.gap[i]!, scale, spread: edge.sd[i]!, league: edge.lg[i]! };
  };
  return {
    bat: side(bat, BAT_TRUST[i]!, batScale), arm: i > HIT ? null : side(arm, ARM_TRUST[i]!, armScale),
    level, total, neutral: sigmoid(total), final: matchupRates(batter, pitcher, stadium ? { stadium } : {})[stat],
  };
}

function combine(bat: Edge, batEra: Environment, arm: Edge, armEra: Environment, context: MatchupContext, meeting?: Environment): MatchupRates {
  const tired = FATIGUE[context.fatigue ?? 0];
  const park = context.stadium?.factors ?? { hr: 1, triple: 1, double: 1, single: 1 };
  const odds = (i: number) => weigh(i, bat, batEra, arm, armEra, meeting).total;
  const double = sigmoid(odds(DOUBLE));
  const triple = sigmoid(odds(TRIPLE));
  const single = Math.max(0.3, 1 - double - triple);
  const parkHits = single * park.single + double * park.double + triple * park.triple;
  const glove = ((context.defense ?? AVERAGE_DEFENSE) - AVERAGE_DEFENSE) * 0.035;
  const middle = (key: 'err' | 'dp' | 'runOut') => (meeting ? meeting[key] : (bat[key] + arm[key]) / 2);
  const hold = context.menOn === undefined ? 0 : arm.hold * (context.menOn ? 1 - MEN_ON_SHARE : -MEN_ON_SHARE);
  const bb = clamp(sigmoid(odds(BB) + tired.bb - hold), 0.005, 0.32);
  const hbp = clamp(sigmoid(odds(HBP)), 0.0005, 0.05);
  const so = clamp(sigmoid(odds(SO) + tired.so + hold), 0.01, 0.58);
  const hr = clamp(sigmoid(odds(HR) - hold) * tired.hr * park.hr, 0.0002, 0.15);
  return {
    bb, hbp, so, hr,
    hit: clamp(sigmoid(odds(HIT) + tired.hit - glove - hold) * (single + double + triple > 0 ? parkHits / (single + double + triple) : 1), 0.12, 0.48),
    double: (double * park.double) / parkHits,
    triple: (triple * park.triple) / parkHits,
    error: middle('err') * Math.exp(-glove * 2),
    // The more balls in play there were, the more chances for two, so the same total means each one was less likely.
    doublePlay: (middle('dp') / TODAY_DP) * Math.sqrt(TODAY_IN_PLAY / (1 - bb - hbp - so - hr)),
    bunt: bat.bunt,
    runOut: middle('runOut'),
    wild: arm.wild,
  };
}

/** Rough run value of one plate appearance (linear weights), used to rate and rank players. */
export function runValue(r: MatchupRates): number {
  const hits = Math.max(0, 1 - r.bb - r.hbp - r.so - r.hr) * r.hit;
  const outs = 1 - r.bb - r.hbp - r.hr - hits;
  return 0.32 * (r.bb + r.hbp) + 1.4 * r.hr + hits * (0.47 + 0.3 * r.double + 0.58 * r.triple) - 0.27 * outs;
}

/** How often he ran when he had the chance, and how often he made it. */
export function stealing(player: Player): { tries: number; success: number } {
  const cached = steals.get(player.id);
  if (cached) return cached;
  const b = player.batting!;
  const [known, caught] = contexts[player.id]!.bat!.cs as [number, number];
  // Being caught wasn't always recorded, so a thin record leans on how often it worked in his leagues.
  const success = (known + 20 * contexts[player.id]!.bat!.steal[1]!) / (known + caught + 20);
  const timesOnFirst = b.h - b.d - b.t - b.hr + b.bb + b.hbp;
  const result = { tries: clamp(b.sb / success / timesOnFirst, 0, 0.85), success: clamp(success, 0.45, 0.92) };
  steals.set(player.id, result);
  return result;
}
const steals = new Map<number, { tries: number; success: number }>();

/** Pitches a starter can give you, from how deep he really went. */
export function starterLimit(player: Player): number {
  const p = player.pitching!;
  if (p.gs < 20) return 85;
  const perStart = (p.outs - (p.g - p.gs) * 4) / p.gs;
  return Math.round(clamp(perStart * 5.3, 78, 135));
}
