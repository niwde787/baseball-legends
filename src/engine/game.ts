import { describePlay, describeSteal, describeWild } from './commentary';
import { getPlayer } from './data/players';
import { getStadium } from './data/stadiums';
import { AVERAGE_DEFENSE, leagueRates, matchupRates, starterLimit, stealing, wildness, type Environment, type MatchupRates } from './matchup';
import { throwPitches } from './pitches';
import { createRng, type Rng } from './rng';
import { emptyLine } from './stats';
import {
  FIELD_SLOTS, RELIEF_SLOTS, STARTER_SLOTS,
  type GameResult, type Outcome, type PitcherSlot, type PlayEvent, type Player, type ReliefSlot, type Side, type Stadium, type StatLine, type Team, type TeamResult,
} from './types';

export interface GameOptions {
  seed: number;
  /** Games each team has already played, which decides whose turn it is to start. */
  rotation?: { away: number; home: number };
  /** Ballpark. Defaults to the home team's own. */
  stadium?: string;
  /** Replaces one side, or both, with average players from a real league. Used to check the engine against history. */
  league?: { environment: Environment; bats: 'real' | 'average'; arms: 'real' | 'average' };
  /** Skip the play-by-play when only the numbers matter. */
  record?: boolean;
}

interface Mound {
  player: Player;
  slot: PitcherSlot;
  thrown: number;
  limit: number;
  /** The save situation he walked into. */
  entry: { lead: number; runners: number };
}

interface Club {
  team: Team;
  side: Side;
  order: Player[];
  next: number;
  mound: Mound;
  appearances: Mound[];
  bullpen: ReliefSlot[];
  defense: number;
  line: number[];
  runs: number;
  hits: number;
  errors: number;
  stats: Record<number, StatLine>;
}

/** A man on base, and the pitcher who has to answer for him. */
interface Runner { player: Player; charged: Mound; earned: boolean }

export const RELIEF_LIMITS: Record<ReliefSlot, number> = { RP1: 50, RP2: 40, RP3: 40, RP4: 30, RP5: 30, CP1: 25 };
const LONG: ReliefSlot[] = ['RP1'];
const MIDDLE: ReliefSlot[] = ['RP3', 'RP2'];
const SETUP: ReliefSlot[] = ['RP5', 'RP4'];
const STARTER_MINIMUM_OUTS = 15;
/** Share of errors that put the batter on. The rest let runners take an extra base. */
const BATTER_REACHES = 0.6;
// How often each of these situations comes up, so that a league's yearly totals come out right.
/** Trips to the plate with someone on first or second, third base open, and fewer than two outs. */
const BUNT_SPOTS = 0.22;
const MEN_ON = 0.46;
const RUN_OUTS_PER_HIT = 1.45;
const LOOSE_ON_OUT = 2.5;
const LOOSE_ON_HIT = 2.7;
const STEAL_CHANCES = 0.88;
/** Outs on the bases per runner today. Where more were thrown out, it's because more were running. */
const TODAY_RUN_OUT = 0.023;
/** How much more often they took the extra base, per out. */
const DARING = 5;

// Fielding matters more up the middle.
export const DEFENSE_WEIGHT = { C: 1.2, '1B': 0.6, '2B': 1.2, '3B': 1, SS: 1.5, LF: 0.7, CF: 1.3, RF: 0.8, DH: 0 } as const;

const other = (side: Side): Side => (side === 'away' ? 'home' : 'away');

export function simulateGame(away: Team, home: Team, options: GameOptions): GameResult {
  return new Game(away, home, options).run();
}

class Game {
  private readonly rng: Rng;
  private readonly textRng: Rng;
  private readonly stadium: Stadium;
  private readonly record: boolean;
  private readonly clubs: Record<Side, Club>;
  private readonly events: PlayEvent[] = [];
  private readonly seed: number;
  private inning = 1;
  private batting: Side = 'away';
  private outs = 0;
  /** Outs there would have been without errors. Once this reaches three, nothing more is earned. */
  private cleanOuts = 0;
  private bases: (Runner | null)[] = [null, null, null];
  private walkOff = false;
  private grounder = false;
  /** Something else that happened on the play. */
  private aside = '';
  private readonly league: GameOptions['league'];
  private over = false;
  /** Pitchers of record, reset whenever the game is tied. */
  private decision: { side: Side; win: Mound; loss: Mound } | null = null;

  constructor(away: Team, home: Team, { seed, rotation = { away: 0, home: 0 }, stadium, record = true, league }: GameOptions) {
    this.league = league;
    this.seed = seed;
    this.rng = createRng(seed);
    // Commentary draws from its own stream, so turning it off never changes the result.
    this.textRng = createRng(seed ^ 0x5f3759df);
    this.record = record;
    this.stadium = getStadium(stadium ?? home.stadium);
    this.clubs = { away: this.club(away, 'away', rotation.away), home: this.club(home, 'home', rotation.home) };
  }

  private club(team: Team, side: Side, played: number): Club {
    const slot = STARTER_SLOTS[played % STARTER_SLOTS.length]!;
    const starter = rosterPlayer(team, slot);
    if (team.order.length !== 9) throw new Error(`${team.name} needs nine batters`);
    let weight = 0;
    let gloves = 0;
    for (const position of FIELD_SLOTS) {
      weight += DEFENSE_WEIGHT[position];
      gloves += DEFENSE_WEIGHT[position] * (rosterPlayer(team, position).defense ?? AVERAGE_DEFENSE);
    }
    const mound: Mound = { player: starter, slot, thrown: 0, limit: this.league?.arms === 'average' ? 100 : starterLimit(starter), entry: { lead: 0, runners: 0 } };
    const club: Club = {
      team, side, order: team.order.map(getPlayer), next: 0, mound, appearances: [mound], defense: this.league ? AVERAGE_DEFENSE : gloves / weight,
      bullpen: RELIEF_SLOTS.filter((s) => team.roster[s] !== undefined), line: [], runs: 0, hits: 0, errors: 0, stats: {},
    };
    for (const player of club.order) club.stats[player.id] = emptyLine();
    club.stats[starter.id] ??= emptyLine();
    return club;
  }

  run(): GameResult {
    this.startHalf();
    while (!this.over) {
      this.considerPitchingChange();
      this.tryToSteal();
      if (this.outs < 3) this.pitchGetsAway();
      if (!this.over && this.outs < 3) this.plateAppearance();
      if (!this.over && this.outs >= 3) this.endHalf();
    }
    return this.finish();
  }

  // --- Flow -----------------------------------------------------------------------------------

  private get offense() { return this.clubs[this.batting]; }
  private get fielding() { return this.clubs[other(this.batting)]; }

  private startHalf() {
    this.outs = 0;
    this.cleanOuts = 0;
    this.bases = [null, null, null];
    this.offense.line.push(0);
    if (this.inning > 9) {
      // Both teams get the automatic runner, whatever the score. He doesn't count against the pitcher's ERA.
      const club = this.offense;
      this.bases[1] = { player: club.order[(club.next + 8) % 9]!, charged: this.fielding.mound, earned: false };
    }
    if (this.record) {
      const half = this.batting === 'away' ? 'Top' : 'Bottom';
      const extra = this.inning > 9 ? ` ${this.bases[1]!.player.name} starts on second.` : '';
      this.emit('inning', `${half} of the ${ordinal(this.inning)}.${extra}`);
    }
  }

  private endHalf() {
    const { away, home } = this.clubs;
    if (this.batting === 'away') {
      if (this.inning >= 9 && home.runs > away.runs) return this.end();
      this.batting = 'home';
    } else {
      if (this.inning >= 9 && home.runs !== away.runs) return this.end();
      this.batting = 'away';
      this.inning++;
    }
    this.startHalf();
  }

  private end() { this.over = true; }

  // --- One plate appearance -------------------------------------------------------------------

  private plateAppearance() {
    const club = this.offense;
    const defense = this.fielding;
    const batter = club.order[club.next]!;
    const mound = defense.mound;
    const pitcher = mound.player;
    const leverage = this.leverage();
    const bat = club.stats[batter.id]!;
    const arm = defense.stats[pitcher.id]!;
    const fatigue = mound.thrown > mound.limit * 1.2 ? 2 : mound.thrown > mound.limit ? 1 : 0;
    const setting = { defense: defense.defense, fatigue, menOn: this.bases.some(Boolean), ...(this.league ? {} : { stadium: this.stadium }) } as const;
    const rates = this.league
      ? leagueRates(this.league.environment, { ...(this.league.bats === 'real' ? { batter } : {}), ...(this.league.arms === 'real' ? { pitcher } : {}) }, setting)
      : matchupRates(batter, pitcher, setting);

    const roll = this.rng();
    const result = roll < rates.bb ? 'walk' : roll < rates.bb + rates.so ? 'strikeout' : 'inPlay';
    const plunked = result === 'inPlay' && roll < rates.bb + rates.so + rates.hbp;
    const pitches = throwPitches(batter, pitcher, result, this.rng, bat, arm);
    mound.thrown += pitches;
    arm.pitches += pitches;
    bat.pa++;

    const runsBefore = club.runs;
    const errorsBefore = defense.errors;
    this.aside = '';
    let outcome: Outcome;
    if (result === 'walk' || plunked) {
      outcome = plunked ? 'hitByPitch' : 'walk';
      if (plunked) { bat.hbp++; arm.pHitBatters++; } else { bat.bb++; arm.pWalks++; }
      this.score(bat, arm, 0.3 * leverage);
      this.advanceOnWalk({ player: batter, charged: mound, earned: true }, bat, leverage);
    } else {
      bat.ab++;
      if (result === 'strikeout') {
        outcome = 'strikeout';
        bat.so++;
        arm.pStrikeouts++;
        this.score(bat, arm, -0.35 * leverage);
        this.recordOuts(1);
      } else if (roll < rates.bb + rates.so + rates.hbp + rates.hr) {
        outcome = 'homer';
        this.homer(batter, mound, bat, arm, leverage);
      } else if (this.buntSpot() && this.rng() < Math.min(0.7, rates.bunt / BUNT_SPOTS / (1 - rates.bb - rates.so - rates.hbp - rates.hr))) {
        outcome = 'bunt';
        bat.ab--;
        const [first, second] = this.bases;
        this.recordOuts(1);
        this.bases = [null, first ?? null, second ?? null];
      } else if (this.rng() < rates.hit) {
        outcome = this.hit(batter, mound, bat, arm, rates, leverage);
      } else {
        outcome = this.ballInPlayOut(batter, mound, bat, arm, rates, leverage);
      }
    }
    const runs = club.runs - runsBefore;
    club.next = (club.next + 1) % 9;

    if (this.record) {
      this.emit('play', describePlay(outcome, batter.name, pitcher.name, runs, this.grounder, this.textRng) + this.aside, { outcome, batterId: batter.id, pitcherId: pitcher.id, pitches, runs, ...(defense.errors > errorsBefore ? { error: true } : {}) });
    }
  }

  private tryToSteal() {
    const [first, second] = this.bases;
    if (!first || second) return;
    const { tries, success } = this.league?.bats === 'average' ? { tries: this.league.environment.steal[0]!, success: this.league.environment.steal[1]! } : stealing(first.player);
    // Few run with a big lead or a big deficit, so they run a bit more often the rest of the time.
    const gap = Math.abs(this.offense.runs - this.fielding.runs);
    if (this.rng() >= (gap > 4 ? 0.25 : 1) * Math.min(0.9, tries / STEAL_CHANCES)) return;
    const legs = this.offense.stats[first.player.id]!;
    const safe = this.rng() < success;
    this.bases = [null, safe ? first : null, this.bases[2] ?? null];
    if (safe) { legs.sb++; legs.mvp += 0.2 * this.leverage(); } else { legs.cs++; legs.mvp -= 0.4 * this.leverage(); this.recordOuts(1); }
    if (this.record) this.emit('steal', describeSteal(first.player.name, safe, this.textRng), { batterId: first.player.id, runs: 0 });
  }

  private buntSpot() {
    const [first, second, third] = this.bases;
    return (first || second) && !third && this.outs < 2;
  }

  private pitchGetsAway() {
    if (!this.bases.some(Boolean)) return;
    const pitcher = this.fielding.mound.player;
    const chance = (this.league?.arms === 'average' ? this.league.environment.wild : wildness(pitcher)) / MEN_ON;
    if (this.rng() >= chance) return;
    const club = this.offense;
    const [first, second, third] = this.bases;
    this.bases = [null, first ?? null, second ?? null];
    if (third) this.scoreRun(third, club.stats[club.order[club.next]!.id]!, this.leverage(), false);
    const runs = third ? 1 : 0;
    if (this.record) this.emit('wild', describeWild(pitcher.name, runs, this.textRng), { pitcherId: pitcher.id, runs });
  }

  /** How fast he is from 1 to 10. League players are all ordinary. */
  private speed(player: Player) { return this.league?.bats === 'average' ? 5 : player.speed ?? 5; }

  private homer(batter: Player, mound: Mound, bat: StatLine, arm: StatLine, leverage: number) {
    bat.h++; bat.hr++;
    arm.pHits++; arm.pHomers++;
    this.offense.hits++;
    const runners = this.bases.filter((r): r is Runner => r !== null).reverse();
    this.bases = [null, null, null];
    // Every runner scores on a walk-off homer, even once the winning run is in.
    const scoring = [...runners, { player: batter, charged: mound, earned: true }];
    for (const runner of scoring) this.scoreRun(runner, bat, leverage, true, true);
    this.score(bat, arm, (1.5 + scoring.length) * leverage);
  }

  private hit(batter: Player, mound: Mound, bat: StatLine, arm: StatLine, rates: MatchupRates, leverage: number): Outcome {
    bat.h++;
    arm.pHits++;
    this.offense.hits++;
    const roll = this.rng();
    const me: Runner = { player: batter, charged: mound, earned: true };
    const [first, second, third] = this.bases;
    const daring = (rates.runOut - TODAY_RUN_OUT) * DARING;
    const quick = (runner: Runner, base: number, perPoint: number) => this.rng() < base + perPoint * (this.speed(runner.player) - 5) + (this.outs === 2 ? 0.12 : 0) + daring;
    let outcome: Outcome;
    let next: (Runner | null)[] = [null, null, null];
    let home: Runner[] = [];
    /** Whoever tried for an extra base, or else the batter stretching his hit. */
    let bold = me;
    if (third) home.push(third);

    if (roll < rates.triple) {
      outcome = 'triple';
      bat.t++;
      if (second) home.push(second);
      if (first) home.push(first);
      next[2] = me;
    } else if (roll < rates.triple + rates.double) {
      outcome = 'double';
      bat.d++;
      if (second) home.push(second);
      if (first) { if (quick(first, 0.42, 0.05)) home.push((bold = first)); else next[2] = first; }
      next[1] = me;
    } else {
      outcome = 'single';
      if (second) { if (quick(second, 0.58, 0.05)) home.push((bold = second)); else next[2] = second; }
      if (first) { if (!next[2] && quick(first, 0.28, 0.04)) next[2] = bold = first; else next[1] = first; }
      next[0] = me;
    }
    this.score(bat, arm, { single: 0.5, double: 0.8, triple: 1.2 }[outcome] * leverage);
    const caught = this.rng() < rates.runOut * RUN_OUTS_PER_HIT;
    if (caught) {
      const at = home.includes(bold) || outcome === 'triple' ? 'home' : next[2] === bold || outcome === 'double' ? 'third' : 'second';
      home = home.filter((r) => r !== bold);
      next = next.map((r) => (r === bold ? null : r));
      this.aside = ` ${bold.player.name} is thrown out at ${at}.`;
    }
    this.bases = next;
    for (const runner of home) this.scoreRun(runner, bat, leverage, true);
    // Runs that crossed first still count. A winning run ends the game before the throw matters.
    if (caught && !this.over) { this.recordOuts(1); this.offense.stats[bold.player.id]!.mvp -= 0.3 * leverage; } else this.aside = '';
    if (!caught && !this.over && this.rng() < rates.error * (1 - BATTER_REACHES) * LOOSE_ON_HIT) {
      this.fielding.errors++;
      this.aside = ' A bad throw lets everyone take another base.';
      const [a, b, c] = this.bases;
      this.bases = [null, a ?? null, b ?? null];
      if (c) this.scoreRun({ ...c, earned: false }, bat, leverage, false);
    }
    return outcome;
  }

  private ballInPlayOut(batter: Player, mound: Mound, bat: StatLine, arm: StatLine, rates: MatchupRates, leverage: number): Outcome {
    const defense = this.fielding;
    const me = (earned: boolean): Runner => ({ player: batter, charged: mound, earned });
    const [first, second, third] = this.bases;

    if (this.rng() < (rates.error * BATTER_REACHES) / (1 - rates.hit)) {
      defense.errors++;
      this.cleanOuts++;
      this.bases = [me(false), first ?? null, second ?? null];
      if (third) this.scoreRun({ ...third, earned: false }, bat, leverage, false);
      return 'error';
    }

    const speed = this.speed(batter) - 5;
    const kind = this.rng();
    this.grounder = kind < 0.45;
    if (kind < 0.45 && this.outs < 2 && first) {
      if (this.rng() < Math.min(0.68, Math.max(0.1, (0.5 - 0.05 * speed) * rates.doublePlay))) {
        bat.dp++;
        this.score(bat, arm, -0.8 * leverage);
        this.recordOuts(2);
        this.bases = [null, null, second ?? null];
        // The run counts if the inning is still alive, but the batter gets no RBI for it.
        if (third && this.outs < 3) this.scoreRun(third, bat, leverage, false);
        else if (third) this.bases = [null, null, null];
        return 'doublePlay';
      }
      if (this.rng() < 0.55) {
        this.score(bat, arm, -0.3 * leverage);
        this.recordOuts(1);
        this.bases = [me(true), null, second ?? null];
        if (third) this.scoreRun(third, bat, leverage, true);
        return 'fieldersChoice';
      }
    }

    // Some errors don't put the batter on. They let everyone else move up.
    if (this.bases.some(Boolean) && this.outs < 2 && this.rng() < rates.error * (1 - BATTER_REACHES) * LOOSE_ON_OUT) {
      defense.errors++;
      this.recordOuts(1);
      this.bases = [null, first ?? null, second ?? null];
      if (third) this.scoreRun({ ...third, earned: false }, bat, leverage, false);
      return 'miscue';
    }

    // The runner has to beat the third out, so nothing advances once there are two down.
    const alive = this.outs < 2;
    this.score(bat, arm, -0.3 * leverage);
    this.recordOuts(1);
    if (!alive) return 'out';
    if (kind < 0.45) {
      // A grounder moves everyone up if there's room, or if they're forced.
      const forced = first && second;
      const scores = third && (forced || this.rng() < 0.42);
      const thirdOpen = !third || scores;
      const secondMoves = second && thirdOpen && (first || this.rng() < 0.6);
      const firstMoves = first && (!second || secondMoves);
      this.bases = [
        first && !firstMoves ? first : null,
        firstMoves ? first : second && !secondMoves ? second : null,
        secondMoves ? second : third && !scores ? third : null,
      ];
      if (scores) this.scoreRun(third, bat, leverage, true);
      return 'out';
    }
    if (kind < 0.82 && second && !third && this.rng() < 0.4) {
      this.bases = [first ?? null, null, second];
      return 'out';
    }
    if (third && kind < 0.82 && this.rng() < 0.85 + 0.03 * (this.speed(third.player) - 5)) {
      bat.ab--;
      bat.sf++;
      this.bases = [first ?? null, second ?? null, null];
      this.scoreRun(third, bat, leverage, true);
      return 'sacFly';
    }
    return 'out';
  }

  private advanceOnWalk(batter: Runner, bat: StatLine, leverage: number) {
    const [first, second, third] = this.bases;
    if (first && second && third) this.scoreRun(third, bat, leverage, true);
    this.bases = [batter, first ?? second ?? null, first && second ? second : third ?? null];
  }

  private recordOuts(count: number) {
    const club = this.fielding;
    const made = Math.min(count, 3 - this.outs);
    this.outs += made;
    this.cleanOuts += made;
    club.stats[club.mound.player.id]!.outs += made;
  }

  private score(bat: StatLine, arm: StatLine, value: number) {
    bat.mvp += value;
    arm.mvp -= value;
  }

  private scoreRun(runner: Runner, bat: StatLine, leverage: number, rbi: boolean, clearsBases = false) {
    if (this.over && !clearsBases) return;
    const club = this.offense;
    const defense = this.fielding;
    club.runs++;
    club.line[club.line.length - 1]! += 1;
    const legs = club.stats[runner.player.id]!;
    legs.r++;
    legs.mvp += 0.2 * leverage;
    if (rbi) { bat.rbi++; bat.mvp += 0.5 * leverage; }
    const charged = defense.stats[runner.charged.player.id]!;
    charged.pRuns++;
    if (runner.earned && this.cleanOuts < 3) charged.pEarned++;
    charged.mvp -= leverage;

    const lead = club.runs - defense.runs;
    if (lead === 0) this.decision = null;
    else if (lead === 1) this.decision = { side: this.batting, win: club.mound, loss: runner.charged };
    if (this.batting === 'home' && this.inning >= 9 && lead > 0) {
      this.walkOff = true;
      this.end();
    }
  }

  // --- Manager --------------------------------------------------------------------------------

  /** How much this moment matters: later, closer, and with more traffic on the bases counts for more. */
  private leverage(): number {
    const lead = this.fielding.runs - this.offense.runs;
    const gap = Math.abs(lead);
    const inning = Math.max(1, 1 + (this.inning - 5) * 0.2);
    const score = gap <= 1 ? 1.7 : gap === 2 ? 1.4 : gap === 3 ? 1.1 : Math.max(0.5, 1 - (gap - 3) * 0.15);
    const [first, second, third] = this.bases;
    const on = Number(!!first) + Number(!!second) + Number(!!third);
    let traffic = 1;
    if (this.outs === 2) traffic = on === 3 ? 2.2 : third ? 1.9 : second ? 1.6 : on ? 1.2 : 1;
    else if (this.outs === 1) traffic = on === 3 ? 1.8 : second && third ? 1.7 : third ? 1.5 : second ? 1.3 : on ? 1.1 : 1;
    else traffic = on === 3 ? 1.6 : second && third ? 1.5 : on ? 1.2 : 1;
    let clutch = 1;
    if (this.inning >= 8 && lead >= 0 && lead <= 3 && lead < on + 1) clutch = this.batting === 'home' && this.inning >= 9 ? 2.5 : 1.5;
    return Math.max(0.25, inning * score * traffic * clutch);
  }

  private considerPitchingChange() {
    const club = this.fielding;
    const { mound, bullpen } = club;
    if (bullpen.length === 0) return;
    // A new pitcher faces at least three batters or finishes the inning, like the current rule.
    const faced = club.stats[mound.player.id]!;
    const isStarter = mound.slot.startsWith('SP');
    if (!isStarter && mound.thrown > 0 && mound.thrown < 10 && this.outs > 0) return;

    const lead = club.runs - this.offense.runs;
    const leverage = this.leverage();
    const available = (slots: ReliefSlot[]) => slots.find((slot) => bullpen.includes(slot));
    const close = Math.abs(lead) <= 3;
    const late = this.inning >= 8;
    let next: ReliefSlot | undefined;
    let reason = '';

    if (this.inning >= 9 && lead > 0 && lead <= 3 && mound.slot !== 'CP1') {
      next = available(['CP1']);
      reason = 'The closer is in to protect the lead.';
    }
    if (!next && (this.inning === 7 || this.inning === 8) && lead > 0 && lead <= 3 && leverage > 1.9 && (isStarter ? mound.thrown > mound.limit * 0.7 : mound.slot !== 'RP4' && mound.slot !== 'RP5')) {
      next = available(SETUP);
      reason = 'A big spot, so they go to a setup man.';
    }
    if (!next && isStarter) {
      const patience = mound.limit * (1 - Math.max(-0.1, leverage - 1) * 0.08);
      if (this.inning >= 5 && mound.thrown >= patience) {
        next = close ? available(late ? [...SETUP, ...MIDDLE, ...LONG] : [...MIDDLE, ...LONG, ...SETUP]) : available([...LONG, ...MIDDLE, ...SETUP]);
        reason = `${mound.player.name} is done after ${mound.thrown} pitches.`;
      } else if (this.inning < 5 && faced.pRuns >= 5 && leverage > 0.8) {
        next = available([...LONG, ...MIDDLE]);
        reason = `${mound.player.name} doesn't have it today.`;
      }
    }
    if (!next && !isStarter && mound.thrown >= mound.limit) {
      const best: ReliefSlot[] = close && late ? [...SETUP, ...MIDDLE, ...LONG] : [...MIDDLE, ...LONG, ...SETUP];
      next = available(late && close ? [...best, 'CP1'] : best) ?? (this.inning >= 9 ? available(['CP1']) : undefined);
      reason = `${mound.player.name} has reached his limit.`;
    }
    if (!next) return;

    const player = rosterPlayer(club.team, next);
    club.bullpen = bullpen.filter((slot) => slot !== next);
    club.mound = { player, slot: next, thrown: 0, limit: RELIEF_LIMITS[next], entry: { lead, runners: this.bases.filter(Boolean).length } };
    club.appearances.push(club.mound);
    club.stats[player.id] ??= emptyLine();
    if (this.record) this.emit('pitching', `${reason} ${player.name} comes in for the ${club.team.name}.`, { pitcherId: player.id });
  }

  // --- Wrapping up ----------------------------------------------------------------------------

  private finish(): GameResult {
    const { away, home } = this.clubs;
    const winner: Side = away.runs > home.runs ? 'away' : 'home';
    const club = this.clubs[winner];
    if (!this.decision) throw new Error('A finished game must have a winner');

    let win = this.decision.win;
    if (win.slot.startsWith('SP') && club.stats[win.player.id]!.outs < STARTER_MINIMUM_OUTS) {
      // A starter needs five innings. Otherwise the win goes to the reliever who did the most.
      const relievers = club.appearances.slice(1);
      const outs = (m: Mound) => club.stats[m.player.id]!.outs;
      win = relievers.toSorted((a, b) => outs(b) - outs(a))[0] ?? win;
    }
    const loss = this.decision.loss;
    const winLine = club.stats[win.player.id]!;
    winLine.w++;
    winLine.mvp += 5;
    const lossLine = this.clubs[other(winner)].stats[loss.player.id]!;
    lossLine.l++;
    lossLine.mvp -= 5;

    const last = club.mound;
    let save: Mound | null = null;
    if (last !== win && club.appearances.length > 1) {
      const { outs } = club.stats[last.player.id]!;
      const { lead, runners } = last.entry;
      // Standard save rule: a lead of three or fewer for an inning, the tying run on deck, or three innings.
      if (lead > 0 && outs > 0 && ((lead <= 3 && outs >= 3) || lead <= runners + 2 || outs >= 9)) save = last;
    }
    if (save) {
      const line = club.stats[save.player.id]!;
      line.sv++;
      line.mvp += 3;
    }

    let mvp = { side: winner, playerId: club.order[0]!.id };
    let best = -Infinity;
    for (const side of ['away', 'home'] as const) {
      for (const [id, line] of Object.entries(this.clubs[side].stats)) {
        // Ties and near-ties go to the winning side.
        const value = line.mvp + (side === winner ? 2 : 0);
        if (value > best) { best = value; mvp = { side, playerId: Number(id) }; }
      }
    }

    if (this.record) {
      const loser = this.clubs[other(winner)];
      this.emit('final', `${this.walkOff ? 'Walk-off! ' : ''}The ${club.team.name} win, ${club.runs}-${loser.runs}.`);
    }
    return {
      seed: this.seed, stadium: this.stadium.name, away: teamResult(away), home: teamResult(home), winner, walkOff: this.walkOff,
      innings: this.inning, winningPitcher: win.player.id, losingPitcher: loss.player.id, savePitcher: save?.player.id ?? null, mvp, events: this.events,
    };
  }

  private emit(kind: PlayEvent['kind'], text: string, extra: Partial<PlayEvent> = {}) {
    this.events.push({
      kind, text, inning: this.inning, top: this.batting === 'away', outs: this.outs,
      bases: this.bases.map((r) => r?.player.id ?? null),
      score: { away: this.clubs.away.runs, home: this.clubs.home.runs }, ...extra,
    });
  }
}

function rosterPlayer(team: Team, slot: keyof Team['roster']): Player {
  const id = team.roster[slot];
  if (id === undefined) throw new Error(`${team.name} has nobody at ${slot}`);
  return getPlayer(id);
}

function teamResult(club: Club): TeamResult {
  return {
    name: club.team.name, order: club.order.map((p) => p.id), pitchers: club.appearances.map((m) => m.player.id),
    line: club.line, runs: club.runs, hits: club.hits, errors: club.errors, stats: club.stats,
  };
}

export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}
