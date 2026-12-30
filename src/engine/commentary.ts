import { pick, type Rng } from './rng';
import type { Outcome } from './types';

const LINES: Record<Outcome, readonly string[]> = {
  strikeout: ['{b} is caught looking. {p} painted the corner.', 'Swung on and missed! {p} gets the strikeout.', '{p} blows a fastball by {b}.', '{b} chases one in the dirt. Strike three.', 'A nasty breaking ball from {p} buckles the knees of {b}.'],
  hitByPitch: ['{p} plunks {b}, who takes his base.', 'Inside, and it catches {b}. Hit by pitch.'],
  walk: ['{p} loses {b} on a full count.', 'Ball four, and {b} takes his base.', '{b} spits on the last one and draws the walk.', '{p} misses low. {b} is aboard.'],
  single: ['{b} ropes a single into left.', '{b} finds a hole through the infield.', '{b} bloops one into shallow center for a base hit.', '{b} lines a single the other way.'],
  double: ['{b} splits the gap for a stand-up double.', '{b} pulls one down the line and cruises into second.', '{b} hits it off the wall in deep center. Double!'],
  triple: ['{b} drives one into the corner and never stops running. Triple!', 'It rattles around in right-center and {b} slides into third!'],
  homer: ['{b} hits it deep to left... gone!', 'High fly ball to right... forget about it! {b} circles the bases.', 'No doubt about that one. {b} goes deep!', '{b} got all of it. A towering shot!'],
  out: ['{b} pops it up. The catcher has it.', '{b} lines out to short.', '{b} flies out to center.', '{b} flies out to left.', '{b} lifts a lazy fly to right.'],
  sacFly: ['{b} lifts one deep enough to bring the runner home. Sacrifice fly.', '{b} flies out to right, and the runner tags and scores.'],
  fieldersChoice: ['{b} grounds into a force and is safe at first.', 'They get the lead runner. {b} reaches on the fielder’s choice.'],
  doublePlay: ['{b} grounds to short... they turn two!', 'A tailor-made double-play ball off the bat of {b}, and they turn it.'],
  miscue: ['{b} is retired, but a wild throw lets the runners move up.', '{b} makes an out, and a throwing error moves everybody up.'],
  bunt: ['{b} lays down a bunt and gives himself up to move the runner along.', 'A perfect sacrifice bunt from {b}.'],
  error: ['{b} hits a routine grounder, but it’s booted! He’s safe on the error.', 'The throw pulls the first baseman off the bag. Error, and {b} is on.'],
};

const GROUNDERS = ['{b} grounds out to second.', '{b} grounds out to short.', '{b} bounces to third. The throw beats him.', '{b} taps one to first.', '{b} hits a comebacker to {p}, who throws him out.'];

export const describeSteal = (runner: string, safe: boolean, rng: Rng): string => pick(safe ? [`${runner} takes off... safe! He steals second.`, `${runner} swipes second.`] : [`${runner} takes off... and he's out trying to steal second.`, `${runner} is cut down at second.`], rng);

/** A pitch that got away. */
export const describeWild = (pitcher: string, runs: number, rng: Rng): string => `${pick([`${pitcher} throws one in the dirt and it gets away.`, `One gets past the catcher.`, `Wild pitch from ${pitcher}.`], rng)} ${runs ? 'A run scores.' : 'Everyone on base moves up.'}`;

/** `grounder` keeps the words true to what the runners did. */
export function describePlay(outcome: Outcome, batter: string, pitcher: string, runs: number, grounder: boolean, rng: Rng): string {
  const text = pick(outcome === 'out' && grounder ? GROUNDERS : LINES[outcome], rng).replaceAll('{b}', batter).replaceAll('{p}', pitcher);
  if (outcome === 'homer') return runs === 4 ? `${text} Grand slam!` : runs > 1 ? `${text} ${runs} runs score.` : text;
  if (runs === 0 || outcome === 'sacFly') return text;
  return `${text} ${runs === 1 ? 'A run scores.' : `${runs} runs score.`}`;
}
