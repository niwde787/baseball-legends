import { getPlayer, players } from './data/players';
import { eraEnvironments } from './data/history';
import { getStadium } from './data/stadiums';
import { leagueRates } from './matchup';
import { shuffle, type Rng } from './rng';
import type { Player, Stadium } from './types';

export const DERBY_SIZE = 8;
export const MIN_HOMERS = 250;
export const derbyPool = players.filter((p) => (p.batting?.hr ?? 0) >= MIN_HOMERS);

/** Spray angle runs from -45 (left-field line) to 45 (right-field line). `null` marks a swing that stayed in the park. */
export interface Swing { homer: { distance: number; angle: number; exitVelocity: number; launchAngle: number } | null }
export interface Round { swings: Swing[]; homers: number; longest: number; bonus: boolean; swingOff: number | null }
export interface DerbyMatch { round: 1 | 2 | 3; seeds: [number, number] | null; result: { rounds: [Round, Round]; winner: number } | null }
/** `field` is in seed order, so seed 1 is `field[0]`. */
export interface Derby { field: number[]; stadium: string; matches: DerbyMatch[] }

const ROUND_SECONDS = { 1: 180, 2: 180, 3: 120 } as const;
const SECONDS_PER_SWING = 5;
const BONUS_SECONDS = 30;
const BONUS_DISTANCE = 440;

export const randomField = (rng: Rng): number[] => shuffle(derbyPool, rng).slice(0, DERBY_SIZE).map((p) => p.id);

export function createDerby(ids: number[], stadium: string): Derby {
  if (new Set(ids).size !== DERBY_SIZE) throw new Error('A derby needs eight different hitters');
  const field = ids.toSorted((a, b) => getPlayer(b).batting!.hr - getPlayer(a).batting!.hr);
  const first: [number, number][] = [[1, 8], [4, 5], [3, 6], [2, 7]];
  return {
    field, stadium,
    matches: [
      ...first.map((seeds): DerbyMatch => ({ round: 1, seeds, result: null })),
      { round: 2, seeds: null, result: null }, { round: 2, seeds: null, result: null }, { round: 3, seeds: null, result: null },
    ],
  };
}

export const seedPlayer = (derby: Derby, seed: number): Player => getPlayer(derby.field[seed - 1]!);
export const nextMatch = (derby: Derby): number => derby.matches.findIndex((m) => m.seeds && !m.result);
export const champion = (derby: Derby): number | null => derby.matches[6]!.result?.winner ?? null;

/** Power in today's terms, so a dead-ball slugger isn't stuck with a dead ball. */
const homersPerAtBat = (p: Player) => leagueRates(eraEnvironments.modern, { batter: p }).hr * 1.12;

function swing(player: Player, stadium: Stadium, rng: Rng): Swing {
  const rate = homersPerAtBat(player);
  if (rng() >= Math.min(0.68, (0.18 + rate * 4.2) * (0.6 + 0.4 * stadium.factors.hr))) return { homer: null };
  const bell = (rng() + rng() + rng()) / 1.5 - 1;
  const distance = Math.round(Math.min(520, Math.max(345, 385 + rate * 450 + (stadium.factors.hr - 1) * 30 + bell * 55)));
  return {
    homer: {
      distance, angle: Math.round((rng() + rng() - 1) * 43),
      exitVelocity: Math.round(99 + (distance - 380) * 0.11 + rng() * 4), launchAngle: Math.round(25 + rng() * 10),
    },
  };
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
    if (s.homer && s.homer.distance >= BONUS_DISTANCE && ++far === 2 && !bonus) { bonus = true; left += BONUS_SECONDS; }
  }
  const homers = swings.filter((s) => s.homer);
  return { swings, homers: homers.length, longest: Math.max(0, ...homers.map((s) => s.homer!.distance)), bonus, swingOff: null };
}

export function playMatch(derby: Derby, index: number, rng: Rng): Derby {
  const match = derby.matches[index];
  if (!match?.seeds || match.result) throw new Error('That matchup is not ready to play');
  const stadium = getStadium(derby.stadium);
  const hitters = match.seeds.map((seed) => seedPlayer(derby, seed)) as [Player, Player];
  const rounds = hitters.map((h) => takeRound(h, stadium, ROUND_SECONDS[match.round], rng)) as [Round, Round];
  let [a, b] = [rounds[0].homers, rounds[1].homers];
  // Ties go to three-swing swing-offs until somebody wins one.
  while (a === b) {
    const tries = hitters.map((h) => [1, 2, 3].filter(() => swing(h, stadium, rng).homer).length) as [number, number];
    rounds.forEach((r, i) => { r.swingOff = tries[i]!; });
    [a, b] = tries;
  }
  const winner = match.seeds[a > b ? 0 : 1];
  const matches = derby.matches.map((m, i) => (i === index ? { ...m, result: { rounds, winner } } : m));
  const fill = (target: number, x: number, y: number) => {
    const [first, second] = [matches[x]!.result, matches[y]!.result];
    if (first && second && !matches[target]!.seeds) matches[target] = { ...matches[target]!, seeds: [first.winner, second.winner] };
  };
  fill(4, 0, 1);
  fill(5, 2, 3);
  fill(6, 4, 5);
  return { ...derby, matches };
}
