import { useEffect, useRef, useState } from 'react';
import { checkHitter, checkPitcher, checkSeason, fillerTeam, hitters as allHitters, pitchers, type HitterCheck, type PitcherCheck, type SeasonCheck } from '../engine/accuracy';
import { checkSeasons } from '../engine/data/history';
import { getPlayer, players } from '../engine/data/players';
import { emptyOdds, runOdds, type Odds } from '../engine/odds';
import { ownSeason, projectAcrossEras } from '../engine/projection';
import { createRng, randomSeed } from '../engine/rng';
import { careerAverage, careerEra, careerOnBase, careerSlugging, formatRate } from '../engine/stats';
import { isComplete } from '../engine/teams';
import { useGame } from '../store/game';
import { Badge, Portrait } from './art';
import { Tabs } from './bits';
import { Table } from './BoxScore';
import { career } from './PlayerPicker';
import { go, wantsCheck } from './route';

type Tab = 'odds' | 'eras' | 'check';

/** Works through a long simulation in short slices, so the page never freezes. */
function useWork<T>(start: () => T, step: (value: T) => T, size: (value: T) => number, goal: number) {
  const [value, setValue] = useState<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const run = () => {
    clearTimeout(timer.current);
    let current = start();
    setValue(current);
    const slice = () => {
      const until = performance.now() + 30;
      while (performance.now() < until && size(current) < goal) current = step(current);
      setValue(current);
      if (size(current) < goal) timer.current = setTimeout(slice, 0);
    };
    timer.current = setTimeout(slice, 0);
  };
  const progress = value === null ? 0 : size(value) / goal;
  return { value, progress, busy: value !== null && progress < 1, run };
}

export function LabScreen() {
  const [tab, setTab] = useState<Tab>(() => (wantsCheck() ? 'check' : 'odds'));
  return (
    <div className="space-y-5">
      <h1 className="text-4xl">The lab</h1>
      <Tabs label="Lab tools" value={tab} onChange={setTab} tabs={[{ id: 'odds', label: 'Matchup odds' }, { id: 'eras', label: 'Player across eras' }, { id: 'check', label: 'Against history' }]} />
      {tab === 'odds' ? <OddsTool /> : tab === 'eras' ? <ErasTool /> : <CheckTool />}
    </div>
  );
}

const Progress = ({ value, label }: { value: number; label: string }) => <div role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} className="h-2 overflow-hidden rounded-full bg-plate"><div className="h-full bg-gold" style={{ width: `${value * 100}%` }} /></div>;

const SERIES = 1000;
function OddsTool() {
  const teams = useGame((s) => s.teams);
  const [length, setLength] = useState<'1' | '7'>('7');
  const rng = useRef(createRng(randomSeed()));
  const { value, busy, progress, run } = useWork<Odds>(emptyOdds, (o) => runOdds(o, teams[0], teams[1], Number(length), 5, rng.current), (o) => o.played, SERIES);
  const ready = teams.every(isComplete);
  const share = (i: 0 | 1) => (value?.played ? value.wins[i] / value.played : 0);
  return (
    <div className="space-y-5">
      <p className="max-w-prose">Plays {teams[0].name} against {teams[1].name} {SERIES.toLocaleString()} times to see who’s really better. Home field swaps every time.</p>
      <div className="flex flex-wrap items-center gap-2">
        <Tabs label="Length" value={length} onChange={setLength} tabs={[{ id: '7', label: 'Best of seven' }, { id: '1', label: 'Single game' }]} />
        <button className="btn btn-main" disabled={!ready || busy} onClick={run}>{busy ? 'Playing…' : 'Run the odds'}</button>
        <button className="btn btn-line" onClick={() => go('setup')}>Change teams</button>
      </div>
      {!ready && <p>Both teams need a full roster first.</p>}
      {busy && <Progress value={progress} label="Playing series" />}
      {value && value.played > 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {([0, 1] as const).map((i) => (
              <div key={i} className="rounded-2xl glass p-4"><div className="flex items-center gap-2"><Badge name={teams[i].name} size={34} /><span className="num truncate text-xl">{teams[i].name}</span></div><p className="num mt-2 text-6xl leading-none">{i === 0 ? Math.round(share(0) * 100) : 100 - Math.round(share(0) * 100)}%</p><p className="mt-1 text-dim">{(value.runs[i] / value.games).toFixed(1)} runs a game</p></div>
            ))}
          </div>
          <div className="flex h-4 overflow-hidden rounded-sm bg-chalk" role="img" aria-label={`${teams[0].name} ${Math.round(share(0) * 100)} percent, ${teams[1].name} ${100 - Math.round(share(0) * 100)} percent`}><div className="bg-gold" style={{ width: `${share(0) * 100}%` }} /></div>
          {length === '7' && <p className="text-dim">{[4, 5, 6, 7].map((n) => `${Math.round(((value.lengths[n] ?? 0) / value.played) * 100)}% end in ${n}`).join(', ')}.</p>}
        </div>
      )}
    </div>
  );
}

const byName = players.filter((p) => p.batting).toSorted((a, b) => a.name.localeCompare(b.name));
function ErasTool() {
  const [id, setId] = useState(() => players.find((p) => p.name === 'Babe Ruth')!.id);
  const player = getPlayer(id);
  const b = player.batting!;
  const scale = 650 / b.pa;
  const own = ownSeason(player);
  const lines = projectAcrossEras(player);
  const n = Math.round;
  const row = (label: string, l: typeof own) => [label, formatRate(l.avg), formatRate(l.obp), formatRate(l.slg), n(l.hr), n(l.d), n(l.t), n(l.bb), n(l.so)];
  return (
    <div className="space-y-5">
      <p className="max-w-prose text-dim">A typical full season (650 trips to the plate) in each era. He stands as far above each league as he did above his own, allowing for how much talent varied at the time.</p>
      <div className="flex items-center gap-4"><Portrait player={player} size={60} /><div className="min-w-0 flex-1"><select className="field max-w-sm text-lg font-semibold" aria-label="Hitter" value={id} onChange={(e) => setId(Number(e.target.value))}>{byName.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select><p className="mt-1 text-dim">{career(player)}</p></div></div>
      <Table caption={`${player.name} in each era`} head={['', 'AVG', 'OBP', 'SLG', 'HR', '2B', '3B', 'BB', 'SO']} highlight={(i) => i === 0}
        rows={[
          ['What he really did', formatRate(careerAverage(b)), formatRate(careerOnBase(b)), formatRate(careerSlugging(b)), n(b.hr * scale), n(b.d * scale), n(b.t * scale), n(b.bb * scale), b.so === null ? 'not kept' : n(b.so * scale)],
          row('Engine, his own years', own), ...lines.map((l) => row(l.label, l)),
        ]} />
    </div>
  );
}

const NAMED = ['Babe Ruth', 'Ty Cobb', 'Ted Williams', 'Josh Gibson', 'Willie Mays', 'Roberto Clemente', 'Hank Aaron', 'Tony Gwynn', 'Barry Bonds', 'Aaron Judge'];
const ARMS = ['Walter Johnson', 'Satchel Paige', 'Sandy Koufax', 'Bob Gibson', 'Tom Seaver', 'Roger Clemens', 'Greg Maddux', 'Pedro Martinez', 'Mariano Rivera', 'Clayton Kershaw'];
type Checks = { done: number; seasons: SeasonCheck[]; bats: HitterCheck[]; arms: PitcherCheck[] };
const JOBS = [...Object.keys(checkSeasons), ...NAMED, ...ARMS];

/** Runs the engine against real seasons and real careers, one at a time. */
function CheckTool() {
  const rng = useRef(createRng(randomSeed()));
  const step = (c: Checks): Checks => {
    const job = JOBS[c.done]!;
    const next = { ...c, done: c.done + 1 };
    if (checkSeasons[job]) return { ...next, seasons: [...c.seasons, checkSeason(job, 700, rng.current)] };
    const hitter = allHitters.find((p) => p.name === job && NAMED.includes(job));
    if (hitter) return { ...next, bats: [...c.bats, checkHitter(hitter, 8000, rng.current, fillerTeam(rng.current, hitter.id))] };
    const arm = pitchers.find((p) => p.name === job)!;
    return { ...next, arms: [...c.arms, checkPitcher(arm, 700, rng.current, fillerTeam(rng.current, arm.id))] };
  };
  const { value, busy, progress, run } = useWork<Checks>(() => ({ done: 0, seasons: [], bats: [], arms: [] }), step, (c) => c.done, JOBS.length);
  return (
    <div className="space-y-5">
      <p className="max-w-prose text-dim">Replays real league seasons and real careers thousands of times, then puts the results next to what happened. Numbers move a little each time, the way luck does.</p>
      <button className="btn btn-main" disabled={busy} onClick={run}>{busy ? 'Replaying history…' : 'Check it against history'}</button>
      {busy && <Progress value={progress} label="Replaying history" />}
      {value && value.seasons.length > 0 && <section><h2 className="mb-3 text-2xl">Runs per team per game</h2><Table caption="Runs per game, real and simulated" head={['Season', 'Real', 'Simulated']} rows={value.seasons.map((s) => [s.season, s.real.toFixed(2), s.simulated.toFixed(2)])} /></section>}
      {value && value.bats.length > 0 && <section><h2 className="mb-3 text-2xl">Hitters</h2><Table caption="Hitters, real and simulated" head={['Average / on-base / slugging', 'Real career', 'Simulated']} rows={value.bats.map((x) => [x.player.name, ...[x.real, x.simulated].map((l) => [l.avg, l.obp, l.slg].map(formatRate).join(' / '))])} /></section>}
      {value && value.arms.length > 0 && <section><h2 className="mb-3 text-2xl">Pitchers</h2><Table caption="Pitchers, real and simulated ERA" head={['ERA', 'Real career', 'Simulated']} rows={value.arms.map((x) => [x.player.name, careerEra(x.player.pitching!).toFixed(2), x.simulated.toFixed(2)])} /></section>}
    </div>
  );
}
