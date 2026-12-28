import { FastForward, Pause, Play, SkipForward } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getPlayer } from '../engine/data/players';
import { ordinal } from '../engine/game';
import { seriesWinner } from '../engine/series';
import { lineSummary } from '../engine/stats';
import type { GameResult, PlayEvent } from '../engine/types';
import { useGame, type Live } from '../store/game';
import { Portrait } from './art';
import { BoxScore } from './BoxScore';
import { go } from './route';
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

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-3xl">{live.title}</h1>
        <p className="text-dim">{result.stadium}</p>
      </div>
      <Scoreboard {...board} batting={done ? null : now.top ? 'away' : 'home'} />
      {done ? <Final live={live} /> : (
        <>
          <Situation event={now} />
          <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center">
            <button className="btn btn-gold px-2 sm:min-w-32 sm:px-4" onClick={() => setPlaying(!playing)}>{playing ? <><Pause className="size-5" aria-hidden />Pause</> : <><Play className="size-5" aria-hidden />Play</>}</button>
            <button className="btn btn-line px-2 whitespace-nowrap sm:px-4" onClick={toNextHalf}><SkipForward className="size-5 max-[359px]:hidden" aria-hidden />Next half</button>
            <button className="btn btn-line" onClick={() => setShown(events.length)}><FastForward className="size-5" aria-hidden />Final</button>
            <div role="group" aria-label="Speed" className="col-span-3 flex gap-2 sm:ml-auto">
              {SPEEDS.map((s, i) => <button key={s.label} className="chip flex-1 justify-center" aria-pressed={i === speed} onClick={() => setSpeed(i)}>{s.label}</button>)}
              {!playing && <button className="chip flex-2 justify-center" onClick={() => setShown(shown + 1)}>Next play</button>}
            </div>
          </div>
        </>
      )}
      <Feed events={events.slice(0, shown)} />
    </div>
  );
}

function Situation({ event }: { event: PlayEvent }) {
  const pitcher = event.pitcherId === undefined ? null : getPlayer(event.pitcherId);
  const batter = event.batterId === undefined ? null : getPlayer(event.batterId);
  const onBase = event.bases.map((id) => (id === null ? null : getPlayer(id).name));
  const names = ['First', 'Second', 'Third'];
  const summary = onBase.flatMap((n, i) => (n ? [`${names[i]}: ${n}`] : [])).join('. ') || 'Bases empty';
  return (
    <section aria-label="Current play" className="grid grid-cols-[auto_1fr] items-center gap-x-5 gap-y-3 rounded-md bg-panel p-4 ring-1 ring-rail">
      <div className="text-center">
        <svg viewBox="0 0 100 78" className="w-26 sm:w-32" role="img" aria-label={summary}>
          {([[72, 46], [50, 24], [28, 46]] as const).map(([x, y], i) => (
            <rect key={i} x={x - 11} y={y - 11} width="22" height="22" rx="1.5" transform={`rotate(45 ${x} ${y})`} fill={event.bases[i] ? 'var(--color-gold)' : 'var(--color-plate)'} stroke="var(--color-chalk)" strokeWidth="2.5" />
          ))}
        </svg>
        <p className="num text-xl leading-tight">{event.top ? 'Top' : 'Bottom'} {ordinal(event.inning)}</p>
        <p className="mt-1 flex items-center justify-center gap-1.5" aria-label={`${event.outs} out`}>
          {[0, 1, 2].map((i) => <span key={i} className={`size-3.5 rounded-full ring-2 ring-chalk/50 ${i < event.outs ? 'bg-stitch' : 'bg-plate'}`} />)}
          <span className="ml-1 text-base text-dim" aria-hidden>out</span>
        </p>
      </div>
      <div className="min-w-0 self-stretch">
        <p aria-live="polite" className={`font-slab flex min-h-22 items-center text-xl leading-tight font-semibold min-[360px]:text-[1.45rem] sm:text-3xl ${event.runs ? 'text-gold' : ''}`}>{event.text}</p>
        {batter && pitcher && (
          <p className="mt-2 flex items-center gap-2 text-base text-dim"><Portrait player={batter} size={30} /><span className="min-w-0 truncate">{batter.name} against {pitcher.name}</span></p>
        )}
      </div>
    </section>
  );
}

function Feed({ events }: { events: PlayEvent[] }) {
  return (
    <section aria-label="Play by play">
      <h2 className="mb-2 text-2xl">Play by play</h2>
      <ol reversed className="max-h-[28rem] overflow-y-auto rounded-md bg-plate/60 text-base" tabIndex={0}>
        {events.map((e, i) => (
          <li key={i} className={e.kind === 'inning' ? 'num sticky top-0 bg-panel px-3 py-1.5 text-lg' : `flex gap-3 border-t border-rail/60 px-3 py-2 ${e.kind === 'pitching' ? 'text-dim' : ''} ${e.runs || e.kind === 'final' ? 'font-semibold text-gold' : ''}`}>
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
    <div className="stock flex items-center gap-4 rounded-sm p-3">
      <Portrait player={player} size={68} />
      <div className="min-w-0"><p className="text-base text-ink-dim">{title}</p><p className="num text-2xl leading-tight">{player.name}</p><p>{detail}</p></div>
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
      <p className="font-slab text-3xl leading-tight font-bold text-gold" role="status">{recap(result)}</p>
      <MvpCard title="Player of the game" playerId={mvp.playerId} detail={lineSummary(result[mvp.side].stats[mvp.playerId]!)} />
      <div className="flex flex-wrap gap-2">
        {from === 'game' && <><button className="btn btn-gold" onClick={playGame}>Play again</button><button className="btn btn-line" onClick={() => go('setup')}>Change teams</button></>}
        {from === 'season' && <><button className="btn btn-gold" onClick={() => go('season')}>Back to the season</button>{season && season.day <= 90 && <button className="btn btn-line" onClick={watchDay}>Watch the next game</button>}</>}
        {active && (from === 'series' || from === 'playoffs') && (
          <>
            {seriesWinner(active) === null && <button className="btn btn-gold" onClick={() => advanceSeries(from, 'watch')}>Watch game {active.games.length + 1}</button>}
            <button className={`btn ${seriesWinner(active) === null ? 'btn-line' : 'btn-gold'}`} onClick={() => go(from === 'series' ? 'series' : 'season')}>Back to the series</button>
          </>
        )}
      </div>
      <BoxScore result={result} />
    </div>
  );
}
