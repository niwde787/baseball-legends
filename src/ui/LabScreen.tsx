import { useEffect, useRef, useState } from 'react';
import { auditChecks, emptyAudit, runAudit, type Audit } from '../engine/audit';
import { getPlayer, players } from '../engine/data/players';
import { emptyOdds, runOdds, type Odds } from '../engine/odds';
import { projectAcrossEras } from '../engine/projection';
import { createRng, randomSeed } from '../engine/rng';
import { formatRate } from '../engine/stats';
import { isComplete } from '../engine/teams';
import { ERAS } from '../engine/matchup';
import { useGame } from '../store/game';
import { Badge, Portrait } from './art';
import { Tabs } from './bits';
import { Table } from './BoxScore';
import { go } from './route';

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
  const [tab, setTab] = useState<Tab>('odds');
  return (
    <div className="space-y-5">
      <h1 className="text-4xl">The lab</h1>
      <Tabs label="Lab tools" value={tab} onChange={setTab} tabs={[{ id: 'odds', label: 'Matchup odds' }, { id: 'eras', label: 'Player across eras' }, { id: 'check', label: 'Realism check' }]} />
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
        <button className="btn btn-gold" disabled={!ready || busy} onClick={run}>{busy ? 'Playing…' : 'Run the odds'}</button>
        <button className="btn btn-line" onClick={() => go('setup')}>Change teams</button>
      </div>
      {!ready && <p>Both teams need a full roster first.</p>}
      {busy && <Progress value={progress} label="Playing series" />}
      {value && value.played > 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {([0, 1] as const).map((i) => (
              <div key={i} className="rounded-md bg-panel p-4 ring-1 ring-rail"><div className="flex items-center gap-2"><Badge name={teams[i].name} size={34} /><span className="num truncate text-xl">{teams[i].name}</span></div><p className="num mt-2 text-6xl leading-none">{Math.round(share(i) * 100)}%</p><p className="mt-1 text-dim">{(value.runs[i] / value.games).toFixed(1)} runs a game</p></div>
            ))}
          </div>
          <div className="flex h-4 overflow-hidden rounded-sm bg-chalk" role="img" aria-label={`${teams[0].name} ${Math.round(share(0) * 100)} percent, ${teams[1].name} ${Math.round(share(1) * 100)} percent`}><div className="bg-gold" style={{ width: `${share(0) * 100}%` }} /></div>
          {length === '7' && <p className="text-dim">{[4, 5, 6, 7].map((n) => `${Math.round(((value.lengths[n] ?? 0) / value.played) * 100)}% end in ${n}`).join(', ')}.</p>}
        </div>
      )}
    </div>
  );
}

const hitters = players.filter((p) => p.batting).toSorted((a, b) => a.name.localeCompare(b.name));
function ErasTool() {
  const [id, setId] = useState(() => players.find((p) => p.name === 'Babe Ruth')!.id);
  const player = getPlayer(id);
  const lines = projectAcrossEras(player);
  const n = Math.round;
  return (
    <div className="space-y-4">
      <p className="max-w-prose">What a typical full season (650 trips to the plate) would look like if he’d played in each era, based on how far he stood above his own league.</p>
      <div className="flex items-center gap-3"><Portrait player={player} size={56} /><select className="field max-w-sm text-lg font-semibold" aria-label="Hitter" value={id} onChange={(e) => setId(Number(e.target.value))}>{hitters.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
      <Table caption={`${player.name} projected in each era`} head={['Era', 'AVG', 'HR', 'RBI', 'R', '2B', '3B', 'BB', 'SO', 'OPS']} highlight={(i) => lines[i]!.era === player.era}
        rows={lines.map((l) => [l.label, formatRate(l.avg), n(l.hr), n(l.rbi), n(l.r), n(l.d), n(l.t), n(l.bb), n(l.so), formatRate(l.ops)])} />
      <p className="text-dim">His own era, {ERAS[player.era].label}, is in gold.</p>
    </div>
  );
}

const GAMES = 5000;
function CheckTool() {
  const rng = useRef(createRng(randomSeed()));
  const { value, busy, progress, run } = useWork<Audit>(emptyAudit, (a) => runAudit(a, 10, rng.current), (a) => a.games, GAMES);
  const checks = value?.games ? auditChecks(value) : [];
  const show = (x: number, c: (typeof checks)[number]) => (c.percent ? `${(x * 100).toFixed(c.digits)}%` : c.digits === 3 ? formatRate(x) : x.toFixed(c.digits));
  const off = checks.filter((c) => c.value < c.low || c.value > c.high).length;
  return (
    <div className="space-y-4">
      <p className="max-w-prose">Plays {GAMES.toLocaleString()} games between random teams and compares the totals with what big-league seasons have looked like since 1990.</p>
      <button className="btn btn-gold" disabled={busy} onClick={run}>{busy ? `${value!.games.toLocaleString()} games played…` : 'Run the check'}</button>
      {busy && <Progress value={progress} label="Playing games" />}
      {checks.length > 0 && <><p role="status">{busy ? 'Settling down as more games are played.' : off === 0 ? 'Everything lands in the big-league range.' : `${off} of ${checks.length} are outside the big-league range, in gold.`}</p>
        <Table caption="Realism check" head={['Measure', 'Here', 'Big leagues']} rows={checks.map((c) => [c.label, show(c.value, c), `${show(c.low, c)} to ${show(c.high, c)}`])} highlight={(i) => checks[i]!.value < checks[i]!.low || checks[i]!.value > checks[i]!.high} /></>}
    </div>
  );
}
