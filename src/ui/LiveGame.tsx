import { FastForward, Pause, Play, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { getPlayer } from '../engine/data/players';
import { ordinal } from '../engine/game';
import { seriesWinner } from '../engine/series';
import { careerEra, lineSummary } from '../engine/stats';
import type { GameResult, PlayEvent } from '../engine/types';
import { byImpact, scoringPlays, type ScoringPlay } from '../engine/winChance';
import { useGame, type Live } from '../store/game';
import { Badge, Portrait } from './art';
import { nudge } from './Backdrop';
import { BoxScore } from './BoxScore';
import { slash } from './PlayerPicker';
import { go } from './route';
import { Plate, Tabs } from './bits';
import { cuesFor, tension } from './sound/cues';
import { sound } from './sound/player';
import { boardAt, Scoreboard } from './Scoreboard';

const SPEEDS = [{ label: '1×', delay: 1500 }, { label: '2×', delay: 700 }, { label: '5×', delay: 260 }] as const;

/** Big plays get time to breathe before the next one. */
const beat = ({ outcome, runs }: PlayEvent) => (outcome === 'homer' ? 3 : runs ? 2 : outcome === 'double' || outcome === 'triple' || outcome === 'doublePlay' ? 1.5 : 1);

export function LiveGame() {
  const live = useGame((s) => s.live);
  useEffect(() => { if (!live) go('home'); }, [live]);
  return live && <OwnGame key={live.result.seed} live={live} />;
}

/** Where a game is, and who's in charge of moving it along. */
export interface Deck {
  shown: number;
  playing: boolean;
  speed: number;
  setPlaying: (on: boolean) => void;
  setSpeed: (speed: number) => void;
  /** Skipping ahead. A game shared with a friend goes without. */
  jump?: (to: number) => void;
}

/** How long a play stays up, in milliseconds. */
export const holdFor = (event: PlayEvent, speed: number) => SPEEDS[speed]!.delay * beat(event);

function OwnGame({ live }: { live: Live }) {
  const { events } = live.result;
  const [shown, setShown] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const done = shown >= events.length;
  const now = events[shown - 1]!;

  useEffect(() => {
    if (!playing || done) return;
    const timer = setTimeout(() => setShown((n) => n + 1), holdFor(now, speed));
    return () => clearTimeout(timer);
  }, [playing, done, speed, shown, now]);

  return <Playback live={live} deck={{ shown, playing, speed, setPlaying, setSpeed, jump: setShown }} actions={<NextSteps live={live} />} />;
}

export function Playback({ live, deck, actions, aside }: { live: Pick<Live, 'result' | 'title'>; deck: Deck; actions: ReactNode; aside?: ReactNode }) {
  const { result } = live;
  const { events } = result;
  const { shown, playing, speed, setPlaying, setSpeed, jump } = deck;
  const done = shown >= events.length;
  const now = events[shown - 1]!;

  const board = useMemo(() => boardAt(events, shown, { away: result.away.name, home: result.home.name }), [events, shown, result]);
  const toNextHalf = () => { const next = events.findIndex((e, i) => i >= shown && (e.kind === 'inning' || e.kind === 'final')); jump?.(next === -1 ? events.length : next + 1); };

  useEffect(() => {
    if (now.kind === 'final') nudge(1);
    else if (now.outcome === 'homer') nudge(1);
    else if (now.runs) nudge(0.6);
    else if (now.kind === 'play') nudge(0.12);
  }, [now]);

  // Only the play that just happened makes a sound. Skipping ahead doesn't replay everything in between.
  const heard = useRef(0);
  const homeWon = result.winner === 'home';
  useEffect(() => {
    if (heard.current === shown) return;
    const next = shown === heard.current + 1;
    heard.current = shown;
    if (next || now.kind === 'final') sound.play(cuesFor(now, { quick: playing && speed === 2, homeWon }));
  }, [shown, now, playing, speed, homeWon]);
  const level = done ? 0 : tension(now) * (playing ? 1 : 0.6);
  useEffect(() => { sound.murmur(level, done ? 9 : 1.2); }, [level, done]);
  useEffect(() => () => sound.murmur(0, 1), []);

  return (
    <div className="space-y-6">
      <h1 className="sr-only">{live.title}</h1>
      <ScoreHeader event={now} away={result.away.name} home={result.home.name} done={done} place={result.stadium} />
      {done ? null : (
        <>
          <Situation events={events} shown={shown} />
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn btn-main min-w-28" onClick={() => setPlaying(!playing)}>{playing ? <><Pause className="size-5" aria-hidden />Pause</> : <><Play className="size-5" aria-hidden />Play</>}</button>
            {jump && <button className="btn btn-line" onClick={toNextHalf}><SkipForward className="size-5" aria-hidden />Next half</button>}
            {jump && <button className="btn btn-line" onClick={() => jump(events.length)}><FastForward className="size-5" aria-hidden />Final</button>}
            <SoundButton />
            <div role="group" aria-label="Speed" className="chips sm:ml-auto">
              {SPEEDS.map((s, i) => <button key={s.label} className="chip" aria-pressed={i === speed} onClick={() => setSpeed(i)}>{s.label}</button>)}
              {!playing && jump && <button className="chip" onClick={() => jump(shown + 1)}>Next play</button>}
            </div>
          </div>
        </>
      )}
      {aside}
      {done && <Final result={result}>{actions}</Final>}
      <Scoreboard {...board} batting={done ? null : now.top ? 'away' : 'home'} />
      {done && <BoxScore result={result} />}
      <Story result={result} shown={shown} done={done} />
    </div>
  );
}

function ScoreHeader({ event, away, home, done, place }: { event: PlayEvent; away: string; home: string; done: boolean; place: string }) {
  const side = (name: string, runs: number, right: boolean) => (
    <div className={`flex min-w-0 items-center gap-3 sm:gap-5 ${right ? 'flex-row-reverse text-right' : ''}`}>
      <div className="min-w-0"><Badge name={name} size={44} /><p className="mt-1.5 truncate font-semibold">{name}</p></div>
      <p className={`num leading-[0.8] ${event.score.away > 9 || event.score.home > 9 ? 'text-[clamp(2.4rem,11.5vw,8rem)]' : 'text-[clamp(3.6rem,17vw,8rem)]'}`}><Plate value={runs} /></p>
    </div>
  );
  const onBase = event.bases.flatMap((id, i) => (id === null ? [] : [`${['First', 'Second', 'Third'][i]}: ${getPlayer(id).name}`])).join('. ') || 'Bases empty';
  return (
    <section aria-label="Score" className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
      {side(away, event.score.away, false)}
      <div className="text-center">
        {done ? <><p className="num text-xl">Final</p><p className="max-w-24 text-sm text-dim">{place}</p></> : (
          <>
            <p className="num text-lg whitespace-nowrap">{event.top ? 'Top' : 'Bottom'} {ordinal(event.inning)}</p>
            <svg viewBox="14 8 72 54" className="mx-auto my-2 w-16 sm:w-20" role="img" aria-label={onBase}>
              {([[70, 44], [50, 24], [30, 44]] as const).map(([x, y], i) => <rect key={i} x={x - 9.5} y={y - 9.5} width="19" height="19" rx="3" transform={`rotate(45 ${x} ${y})`} fill={event.bases[i] ? 'var(--color-gold)' : 'rgb(170 195 255 / 0.16)'} />)}
            </svg>
            <p className="flex justify-center gap-1.5" role="img" aria-label={`${event.outs} out`}>{[0, 1, 2].map((i) => <span key={i} className={`size-2.5 rounded-full ${i < event.outs ? 'bg-stitch' : 'bg-[rgb(170_195_255/0.2)]'}`} />)}</p>
          </>
        )}
      </div>
      {side(home, event.score.home, true)}
    </section>
  );
}

const HITS = new Set(['single', 'double', 'triple', 'homer']);
const NOT_AT_BAT = new Set(['walk', 'hitByPitch', 'sacFly', 'bunt']);

function Situation({ events, shown }: { events: PlayEvent[]; shown: number }) {
  const event = events[shown - 1]!;
  const batter = event.kind !== 'play' || event.batterId === undefined ? null : getPlayer(event.batterId);
  const pitcher = event.kind !== 'play' || event.pitcherId === undefined ? null : getPlayer(event.pitcherId);
  const today = events.slice(0, shown).filter((e) => e.kind === 'play' && e.batterId === event.batterId);
  const hits = today.filter((e) => HITS.has(e.outcome!)).length;
  const atBats = today.filter((e) => !NOT_AT_BAT.has(e.outcome!)).length;
  return (
    <section aria-label="Current play">
      <p key={shown} aria-live="polite" className={`arrive flex min-h-[7.5rem] items-end text-[clamp(1.7rem,6.2vw,3.4rem)] leading-[1.06] font-extrabold tracking-tight text-balance sm:min-h-[9rem] ${event.runs ? 'text-gold' : event.kind === 'play' || event.kind === 'steal' ? '' : 'text-dim'}`}>{event.text}</p>
      <div className="mt-5 grid min-h-[4.6rem] gap-3 sm:grid-cols-2">
        {batter && pitcher && (
          <>
            <div className="flex items-center gap-3"><Portrait player={batter} size={46} /><p className="min-w-0 leading-snug"><span className="font-semibold">{batter.name}</span>, {hits}-for-{atBats} today<span className="block truncate text-sm text-dim">Career {slash(batter)}</span></p></div>
            <div className="flex items-center gap-3"><Portrait player={pitcher} size={46} /><p className="min-w-0 leading-snug"><span className="font-semibold">{pitcher.name}</span> pitching<span className="block truncate text-sm text-dim">Career {careerEra(pitcher.pitching!).toFixed(2)} ERA, {pitcher.pitching!.so.toLocaleString()} strikeouts</span></p></div>
          </>
        )}
      </div>
    </section>
  );
}

function SoundButton() {
  const { sound: on, setSound } = useGame();
  const status = useSyncExternalStore(sound.subscribe, sound.status);
  const press = () => {
    // If it should be on but isn't running, a tap means "start it", not "turn it off".
    if (on && status === 'on') { setSound(false); return; }
    sound.greet();
    setSound(true);
  };
  const label = !on ? 'Sound off' : status === 'on' ? 'Sound on' : status === 'failed' ? 'Sound failed' : 'Tap for sound';
  return (
    <>
      <button className={`btn btn-line px-3.5 ${on && status === 'on' ? '' : 'text-gold'}`} onClick={press}>{on && status === 'on' ? <Volume2 className="size-5" aria-hidden /> : <VolumeX className="size-5" aria-hidden />}{label}</button>
      {on && status === 'failed' && <p className="order-last w-full text-sm text-dim">Your browser refused to play sound ({sound.failure()}).</p>}
    </>
  );
}

/** The play-by-play, with the scoring plays beside it. Phones switch between the two. */
function Story({ result, shown, done }: { result: GameResult; shown: number; done: boolean }) {
  const { events } = result;
  const [view, setView] = useState<'plays' | 'scoring'>(done ? 'scoring' : 'plays');
  const all = useMemo(() => scoringPlays(events), [events]);
  const scoring = useMemo(() => all.filter((p) => p.index < shown), [all, shown]);
  return (
    <div>
      <div className="mb-3 lg:hidden">
        <Tabs label="Game story" value={view} onChange={setView} tabs={[{ id: 'plays', label: 'Play by play' }, { id: 'scoring', label: `Scoring plays${scoring.length ? ` (${scoring.length})` : ''}` }]} />
      </div>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <div className={`min-w-0 ${view === 'plays' ? '' : 'hidden lg:block'}`}><Feed events={events.slice(0, shown)} /></div>
        <div className={`min-w-0 ${view === 'scoring' ? '' : 'hidden lg:block'}`}><ScoringPlays plays={scoring} away={result.away.name} home={result.home.name} /></div>
      </div>
    </div>
  );
}

const percent = (swing: number) => (swing < 0.005 ? '<1%' : `+${Math.round(swing * 100)}%`);

function ScoringPlays({ plays, away, home }: { plays: ScoringPlay[]; away: string; home: string }) {
  const [sort, setSort] = useState<'impact' | 'time'>('impact');
  const list = sort === 'impact' ? byImpact(plays) : plays;
  const most = Math.max(0.01, ...plays.map((p) => p.swing));
  return (
    <section aria-label="Scoring plays">
      <div className="mb-2 flex min-h-12 flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl max-lg:sr-only">Scoring plays</h2>
        {plays.length > 1 && (
          <div role="group" aria-label="Sort scoring plays" className="chips">
            <button className="chip" aria-pressed={sort === 'impact'} onClick={() => setSort('impact')}>Biggest first</button>
            <button className="chip" aria-pressed={sort === 'time'} onClick={() => setSort('time')}>In order</button>
          </div>
        )}
      </div>
      {plays.length === 0 ? <p className="glass rounded-2xl px-4 py-5 text-dim">Nobody has scored yet.</p> : (
        <>
          <ol className="glass max-h-[28rem] divide-y divide-rail overflow-y-auto rounded-2xl" tabIndex={0}>
            {list.map(({ event, index, side, swing }) => {
              const team = side === 'away' ? away : home;
              return (
                <li key={index} className="flex gap-3 px-4 py-3">
                  <Badge name={team} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="leading-snug font-semibold">{event.text}</p>
                    <p className="mt-0.5 text-sm text-dim">{event.top ? 'Top' : 'Bottom'} {ordinal(event.inning)}, {away} {event.score.away}, {home} {event.score.home}</p>
                    <span aria-hidden className="mt-2 block h-1.5 rounded-full bg-chalk/10"><span className="block h-full rounded-full bg-gold" style={{ width: `${(swing / most) * 100}%` }} /></span>
                  </div>
                  <p className="num shrink-0 text-2xl leading-tight text-gold" aria-label={`${percent(swing)} for the ${team}`}>{percent(swing)}</p>
                </li>
              );
            })}
          </ol>
          <p className="mt-2 text-sm text-dim">The percentage is how much the play raised that team’s chance of winning, if both teams were average.</p>
        </>
      )}
    </section>
  );
}

function Feed({ events }: { events: PlayEvent[] }) {
  return (
    <section aria-label="Play by play">
      <div className="mb-2 flex min-h-12 items-center max-lg:sr-only"><h2 className="text-2xl">Play by play</h2></div>
      <ol reversed className="max-h-[28rem] overflow-y-auto rounded-2xl glass text-base" tabIndex={0}>
        {events.map((e, i) => (
          <li key={i} className={e.kind === 'inning' ? 'sticky top-0 bg-panel px-4 py-2 font-bold' : `flex gap-3 border-t border-rail px-4 py-2.5 ${e.kind === 'pitching' ? 'text-dim' : ''} ${e.runs || e.kind === 'final' ? 'font-semibold text-gold' : ''}`}>
            <span className="flex-1">{e.text}</span>
            {!!e.runs && <span className="num shrink-0">{e.score.away}-{e.score.home}</span>}
          </li>
        )).reverse()}
      </ol>
    </section>
  );
}

export function MvpCard({ title, playerId, detail }: { title: string; playerId: number; detail: string }) {
  const player = getPlayer(playerId);
  return (
    <div className="glass flex items-center gap-4 rounded-2xl p-4">
      <Portrait player={player} size={68} />
      <div className="min-w-0"><p className="text-base text-dim">{title}</p><p className="num text-2xl leading-tight">{player.name}</p><p>{detail}</p></div>
    </div>
  );
}

const recap = (r: GameResult): string => {
  const win = r[r.winner];
  const lose = r[r.winner === 'home' ? 'away' : 'home'];
  const by = win.runs - lose.runs;
  if (r.walkOff) return `The ${win.name} walked it off in the ${ordinal(r.innings)}, ${win.runs}-${lose.runs}.`;
  if (lose.runs === 0) return `The ${win.name} shut out the ${lose.name}, ${win.runs}-0.`;
  if (r.innings > 9) return `It took ${r.innings} innings, but the ${win.name} outlasted the ${lose.name}, ${win.runs}-${lose.runs}.`;
  if (by >= 6) return `The ${win.name} ran away with it, ${win.runs}-${lose.runs}.`;
  if (by === 1) return `The ${win.name} held on by a run, ${win.runs}-${lose.runs}.`;
  return `The ${win.name} beat the ${lose.name}, ${win.runs}-${lose.runs}.`;
};

function Final({ result, children }: { result: GameResult; children: ReactNode }) {
  const { mvp } = result;
  return (
    <div className="space-y-4">
      <p className="text-[clamp(1.9rem,6.5vw,3.6rem)] leading-[1.05] font-extrabold tracking-tight text-gold" role="status">{recap(result)}</p>
      <MvpCard title="Player of the game" playerId={mvp.playerId} detail={lineSummary(result[mvp.side].stats[mvp.playerId]!)} />
      {children}
    </div>
  );
}

function NextSteps({ live: { from } }: { live: Live }) {
  const { playGame, watchDay, advanceSeries, series, playoffs, season } = useGame();
  const active = from === 'series' ? series : from === 'playoffs' ? playoffs?.series : null;
  return (
    <div className="flex flex-wrap gap-2">
      {from === 'game' && <><button className="btn btn-main" onClick={playGame}>Play again</button><button className="btn btn-line" onClick={() => go('setup')}>Change teams</button></>}
      {from === 'season' && <><button className="btn btn-main" onClick={() => go('season')}>Back to the season</button>{season && season.day <= 90 && <button className="btn btn-line" onClick={watchDay}>Watch the next game</button>}</>}
      {active && (from === 'series' || from === 'playoffs') && (
        <>
          {seriesWinner(active) === null && <button className="btn btn-main" onClick={() => advanceSeries(from, 'watch')}>Watch game {active.games.length + 1}</button>}
          <button className={`btn ${seriesWinner(active) === null ? 'btn-line' : 'btn-main'}`} onClick={() => go(from === 'series' ? 'series' : 'season')}>Back to the series</button>
        </>
      )}
    </div>
  );
}
