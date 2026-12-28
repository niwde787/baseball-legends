import { FastForward, Pause, Play, SkipForward } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getPlayer } from '../engine/data/players';
import { ordinal } from '../engine/game';
import { seriesWinner } from '../engine/series';
import { careerEra, lineSummary } from '../engine/stats';
import type { GameResult, PlayEvent } from '../engine/types';
import { useGame, type Live } from '../store/game';
import { Badge, Portrait } from './art';
import { nudge } from './Backdrop';
import { BoxScore } from './BoxScore';
import { slash } from './PlayerPicker';
import { go } from './route';
import { Plate } from './bits';
import { boardAt, Scoreboard } from './Scoreboard';

const SPEEDS = [{ label: '1×', delay: 1500 }, { label: '2×', delay: 700 }, { label: '5×', delay: 260 }] as const;

export function LiveGame() {
  const live = useGame((s) => s.live);
  useEffect(() => { if (!live) go('home'); }, [live]);
  return live && <Playback key={live.result.seed} live={live} />;
}

function Playback({ live }: { live: Live }) {
  const { result } = live;
  const { events } = result;
  const [shown, setShown] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const done = shown >= events.length;
  const now = events[shown - 1]!;

  useEffect(() => {
    if (!playing || done) return;
    // Let a scoring play breathe before moving on.
    const timer = setTimeout(() => setShown((n) => n + 1), SPEEDS[speed]!.delay * (now.runs ? 1.7 : 1));
    return () => clearTimeout(timer);
  }, [playing, done, speed, shown, now.runs]);

  const board = useMemo(() => boardAt(events, shown, { away: result.away.name, home: result.home.name }), [events, shown, result]);
  const toNextHalf = () => { const next = events.findIndex((e, i) => i >= shown && (e.kind === 'inning' || e.kind === 'final')); setShown(next === -1 ? events.length : next + 1); };

  useEffect(() => {
    if (now.kind === 'final') nudge(1);
    else if (now.outcome === 'homer') nudge(1);
    else if (now.runs) nudge(0.6);
    else if (now.kind === 'play') nudge(0.12);
  }, [now]);

  return (
    <div className="space-y-6">
      <h1 className="sr-only">{live.title}</h1>
      <ScoreHeader event={now} away={result.away.name} home={result.home.name} done={done} place={result.stadium} />
      {done ? null : (
        <>
          <Situation events={events} shown={shown} />
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn btn-main min-w-28" onClick={() => setPlaying(!playing)}>{playing ? <><Pause className="size-5" aria-hidden />Pause</> : <><Play className="size-5" aria-hidden />Play</>}</button>
            <button className="btn btn-line" onClick={toNextHalf}><SkipForward className="size-5" aria-hidden />Next half</button>
            <button className="btn btn-line" onClick={() => setShown(events.length)}><FastForward className="size-5" aria-hidden />Final</button>
            <div role="group" aria-label="Speed" className="chips sm:ml-auto">
              {SPEEDS.map((s, i) => <button key={s.label} className="chip" aria-pressed={i === speed} onClick={() => setSpeed(i)}>{s.label}</button>)}
              {!playing && <button className="chip" onClick={() => setShown(shown + 1)}>Next play</button>}
            </div>
          </div>
        </>
      )}
      {done && <Final live={live} />}
      <Scoreboard {...board} batting={done ? null : now.top ? 'away' : 'home'} />
      {done && <BoxScore result={result} />}
      <Feed events={events.slice(0, shown)} />
    </div>
  );
}

function ScoreHeader({ event, away, home, done, place }: { event: PlayEvent; away: string; home: string; done: boolean; place: string }) {
  const side = (name: string, runs: number, right: boolean) => (
    <div className={`flex min-w-0 items-center gap-3 sm:gap-5 ${right ? 'flex-row-reverse text-right' : ''}`}>
      <div className="min-w-0"><Badge name={name} size={44} /><p className="mt-1.5 truncate font-semibold">{name}</p></div>
      <p className="num text-[clamp(3.6rem,17vw,8rem)] leading-[0.8]"><Plate value={runs} /></p>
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
const NOT_AT_BAT = new Set(['walk', 'hitByPitch', 'sacFly']);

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

function Feed({ events }: { events: PlayEvent[] }) {
  return (
    <section aria-label="Play by play">
      <h2 className="mb-2 text-2xl">Play by play</h2>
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

function Final({ live: { result, from } }: { live: Live }) {
  const { playGame, watchDay, advanceSeries, series, playoffs, season } = useGame();
  const { mvp } = result;
  const active = from === 'series' ? series : from === 'playoffs' ? playoffs?.series : null;
  return (
    <div className="space-y-4">
      <p className="text-[clamp(1.9rem,6.5vw,3.6rem)] leading-[1.05] font-extrabold tracking-tight text-gold" role="status">{recap(result)}</p>
      <MvpCard title="Player of the game" playerId={mvp.playerId} detail={lineSummary(result[mvp.side].stats[mvp.playerId]!)} />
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
    </div>
  );
}
