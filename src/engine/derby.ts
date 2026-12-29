import { getPlayer, players } from './data/players';
import { eraEnvironments } from './data/history';
import { getStadium } from './data/stadiums';
import { crossing, fly, type Launch } from './flight';
import { leagueRates } from './matchup';
import { shuffle, type Rng } from './rng';
import type { Player, Stadium } from './types';

/** Two is a single head-to-head. With ten, the bottom four play in for the last two spots. */
export const DERBY_SIZES = [2, 8, 10] as const;
export type DerbySize = (typeof DERBY_SIZES)[number];
export const MIN_HOMERS = 250;
export const derbyPool = players.filter((p) => (p.batting?.hr ?? 0) >= MIN_HOMERS);

/** `angle` is where it lands, from -45 (left-field line) to 45 (right-field line). `wall` is the spot where it left the park. */
export interface Homer extends Launch { distance: number; angle: number; height: number; time: number; wall: { distance: number; height: number; over: number } }
/** `null` marks a swing that stayed in the park. */
export interface Swing { homer: Homer | null }
export interface Round { swings: Swing[]; homers: number; longest: number; bonus: boolean; swingOff: number | null }
export type DerbyRound = 'duel' | 'playIn' | 'quarter' | 'semi' | 'final';
/** A `null` seed is a spot still to be won. `next` is where the winner goes: which match, and which side of it. */
export interface DerbyMatch { round: DerbyRound; seeds: [number | null, number | null]; next: [match: number, side: 0 | 1] | null; result: { rounds: [Round, Round]; winner: number } | null }
/** `field` is in seed order, so seed 1 is `field[0]`. */
export interface Derby { field: number[]; stadium: string; matches: DerbyMatch[] }

const ROUND_SECONDS: Record<DerbyRound, number> = { duel: 180, playIn: 180, quarter: 180, semi: 180, final: 120 };
const SECONDS_PER_SWING = 5;
const BONUS_SECONDS = 30;
/** Two shots this long earn bonus time. In thin air 440 feet is routine, so the mark goes up. */
export const bonusDistance = (stadium: Stadium): number => (stadium.elevation ? 475 : 440);

/** Draws hitters at random, keeping any that are already picked. */
export const randomField = (rng: Rng, size: DerbySize = 8, keep: readonly number[] = []): number[] => [...keep, ...shuffle(derbyPool.filter((p) => !keep.includes(p.id)), rng).map((p) => p.id)].slice(0, size);

type Plan = [round: DerbyRound, a: number | null, b: number | null, next: DerbyMatch['next']];
const PLANS: Record<DerbySize, Plan[]> = {
  2: [['duel', 1, 2, null]],
  8: [
    ['quarter', 1, 8, [4, 0]], ['quarter', 4, 5, [4, 1]], ['quarter', 3, 6, [5, 0]], ['quarter', 2, 7, [5, 1]],
    ['semi', null, null, [6, 0]], ['semi', null, null, [6, 1]], ['final', null, null, null],
  ],
  10: [
    ['playIn', 8, 9, [2, 1]], ['playIn', 7, 10, [5, 1]],
    ['quarter', 1, null, [6, 0]], ['quarter', 4, 5, [6, 1]], ['quarter', 3, 6, [7, 0]], ['quarter', 2, null, [7, 1]],
    ['semi', null, null, [8, 0]], ['semi', null, null, [8, 1]], ['final', null, null, null],
  ],
};

export function createDerby(ids: number[], stadium: string): Derby {
  const size = DERBY_SIZES.find((n) => n === ids.length);
  if (!size || new Set(ids).size !== size) throw new Error('A derby needs two, eight or ten different hitters');
  const field = ids.toSorted((a, b) => getPlayer(b).batting!.hr - getPlayer(a).batting!.hr);
  return { field, stadium, matches: PLANS[size].map(([round, a, b, next]) => ({ round, seeds: [a, b], next, result: null })) };
}

export const seedPlayer = (derby: Derby, seed: number): Player => getPlayer(derby.field[seed - 1]!);
export const nextMatch = (derby: Derby): number => derby.matches.findIndex((m) => m.seeds.every((s) => s !== null) && !m.result);
export const champion = (derby: Derby): number | null => derby.matches.at(-1)!.result?.winner ?? null;

/** Power in today's terms, so a dead-ball slugger isn't stuck with a dead ball. */
const homersPerAtBat = (p: Player) => leagueRates(eraEnvironments.modern, { batter: p }).hr * 1.12;

const bell = (rng: Rng) => (rng() + rng() + rng() + rng() - 2) * 1.73;

/** Finds a swing by this hitter that really clears the wall in this park. */
export function homer(player: Player, stadium: Stadium, rng: Rng): Homer {
  const power = 100.5 + homersPerAtBat(player) * 85;
  for (let tries = 0; ; tries++) {
    // Every few misses it swings a little harder, so a tough park can't stall it.
    const launch: Launch = { exitVelocity: Math.min(122, power + bell(rng) * 3.6 + tries * 0.05), launchAngle: Math.min(42, Math.max(19, 28.5 + bell(rng) * 4.6)), spray: (rng() + rng() - 1) * 41 };
    const flight = fly(launch, stadium.elevation);
    const wall = crossing(flight, stadium);
    if (!wall || wall.over <= 0) continue;
    return { ...launch, distance: Math.round(flight.distance), angle: flight.angle, height: Math.round(flight.height), time: flight.time, wall: { distance: Math.round(wall.distance), height: wall.height, over: wall.over } };
  }
}

function swing(player: Player, stadium: Stadium, rng: Rng): Swing {
  const chance = Math.min(0.68, (0.18 + homersPerAtBat(player) * 4.2) * (0.6 + 0.4 * stadium.factors.hr));
  return { homer: rng() < chance ? homer(player, stadium, rng) : null };
}

function takeRound(player: Player, stadium: Stadium, seconds: number, rng: Rng): Round {
  const swings: Swing[] = [];
  let left = seconds;
  let far = 0;
  let bonus = false;
  while (left > 0) {
    left -= SECONDS_PER_SWING;
    const s = swing(player, stadium, rng);
    swings.push(s);
    if (s.homer && s.homer.distance >= bonusDistance(stadium) && ++far === 2 && !bonus) { bonus = true; left += BONUS_SECONDS; }
  }
  const homers = swings.filter((s) => s.homer);
  return { swings, homers: homers.length, longest: Math.max(0, ...homers.map((s) => s.homer!.distance)), bonus, swingOff: null };
}

export function playMatch(derby: Derby, index: number, rng: Rng): Derby {
  const match = derby.matches[index];
  const [one, two] = match?.seeds ?? [null, null];
  if (!match || match.result || one === null || two === null) throw new Error('That matchup is not ready to play');
  const stadium = getStadium(derby.stadium);
  const hitters: [Player, Player] = [seedPlayer(derby, one), seedPlayer(derby, two)];
  const rounds = hitters.map((h) => takeRound(h, stadium, ROUND_SECONDS[match.round], rng)) as [Round, Round];
  let [a, b] = [rounds[0].homers, rounds[1].homers];
  // Ties go to three-swing swing-offs until somebody wins one.
  while (a === b) {
    const tries = hitters.map((h) => [1, 2, 3].filter(() => swing(h, stadium, rng).homer).length) as [number, number];
    rounds.forEach((r, i) => { r.swingOff = tries[i]!; });
    [a, b] = tries;
  }
  const winner = a > b ? one : two;
  const matches = derby.matches.map((m, i): DerbyMatch => {
    if (i === index) return { ...m, result: { rounds, winner } };
    if (match.next?.[0] !== i) return m;
    return { ...m, seeds: match.next[1] === 0 ? [winner, m.seeds[1]] : [m.seeds[0], winner] };
  });
  return { ...derby, matches };
}
