import { Shuffle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getPlayer } from '../engine/data/players';
import { getStadium, stadiums } from '../engine/data/stadiums';
import { champion, createDerby, derbyPool, MIN_HOMERS, nextMatch, playMatch, randomField, seedPlayer, type Derby, type Round } from '../engine/derby';
import { createRng, randomSeed } from '../engine/rng';
import { battingRating } from '../engine/teams';
import type { Player } from '../engine/types';
import { Ballpark, polar, Portrait } from './art';
import { MvpCard } from './LiveGame';
import { PlayerPicker } from './PlayerPicker';

const ROUND_NAMES = { 1: 'First round', 2: 'Semifinal', 3: 'Final' } as const;
const poolIds = new Set(derbyPool.map((p) => p.id));
const rate = (p: Player) => battingRating(p.id);

export function DerbyScreen() {
  const [field, setField] = useState(() => randomField(createRng(randomSeed())));
  const [park, setPark] = useState('Yankee Stadium');
  const [derby, setDerby] = useState<Derby | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  if (derby) return <DerbyRun derby={derby} onChange={setDerby} onQuit={() => setDerby(null)} />;
  return (
    <div className="space-y-5">
      <div><h1 className="text-4xl">Home run derby</h1><p className="mt-1 max-w-prose text-dim">Eight hitters with at least {MIN_HOMERS} career homers. Three minutes each, two in the final, and 30 bonus seconds for two shots of 440 feet or more.</p></div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {field.map((id, i) => (
          <li key={id}><button className="stock flex w-full items-center gap-3 rounded-sm p-2 text-left hover:bg-white" onClick={() => setEditing(i)}><Portrait player={getPlayer(id)} size={48} /><span className="flex-1"><span className="num block text-xl leading-tight">{getPlayer(id).name}</span><span className="text-ink-dim">{getPlayer(id).batting!.hr} career homers</span></span><span className="text-base underline underline-offset-4">Change</span></button></li>
        ))}
      </ul>
      <label className="block max-w-md"><span className="mb-1 block text-dim">Ballpark</span><select className="field" value={park} onChange={(e) => setPark(e.target.value)}>{stadiums.map((s) => <option key={s.name}>{s.name}</option>)}</select></label>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-gold" onClick={() => setDerby(createDerby(field, park))}>Start the derby</button>
        <button className="btn btn-line" onClick={() => setField(randomField(createRng(randomSeed())))}><Shuffle className="size-5" aria-hidden />New hitters</button>
      </div>
      {editing !== null && <PlayerPicker title="Derby hitter" side="bat" rating={rate} allowed={(p) => poolIds.has(p.id) && !field.includes(p.id)} onClose={() => setEditing(null)} onPick={(p) => { setField(field.map((id, i) => (i === editing ? p.id : id))); setEditing(null); }} />}
    </div>
  );
}

function DerbyRun({ derby, onChange, onQuit }: { derby: Derby; onChange: (d: Derby) => void; onQuit: () => void }) {
  const [watching, setWatching] = useState<number | null>(null);
  const [settled, setSettled] = useState(true);
  // The bracket shows how things stood before this matchup until it has played out.
  const [before, setBefore] = useState(derby);
  const shown = settled ? derby : before;
  const next = nextMatch(derby);
  const winner = settled ? champion(derby) : null;
  const current = watching === null ? null : derby.matches[watching]!;
  const play = () => { setBefore(derby); onChange(playMatch(derby, next, createRng(randomSeed()))); setWatching(next); setSettled(false); scrollTo({ top: 0 }); };
  const names = (seeds: [number, number]) => seeds.map((s) => seedPlayer(derby, s).name).join(' vs. ');

  return (
    <div className="space-y-5">
      <h1 className="text-4xl">{winner !== null ? `${seedPlayer(derby, winner).name} wins the derby` : current ? ROUND_NAMES[current.round] : 'Home run derby'}</h1>
      {winner !== null && <MvpCard title={`Champion, ${derby.stadium}`} playerId={seedPlayer(derby, winner).id} detail={`${derby.matches.filter((m) => m.seeds!.includes(winner)).reduce((t, m) => t + m.result!.rounds[m.seeds!.indexOf(winner)]!.homers, 0)} homers over three rounds`} />}
      {current?.result && <Matchup key={watching} derby={derby} match={watching!} onSettled={() => setSettled(true)} />}
      <div className="flex flex-wrap gap-2">
        {next >= 0 && <button className="btn btn-gold max-w-full" disabled={!settled} onClick={play}>{watching === null ? 'First matchup' : 'Next'}: {names(derby.matches[next]!.seeds!)}</button>}
        <button className={`btn ${next < 0 && settled ? 'btn-gold' : 'btn-line'}`} onClick={onQuit}>New derby</button>
      </div>
      <section aria-label="Bracket">
        <h2 className="mb-2 text-2xl">Bracket</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {([1, 2, 3] as const).map((round) => (
            <div key={round}>
              <h3 className="mb-2 text-lg text-dim">{ROUND_NAMES[round]}{round === 2 && 's'}</h3>
              <ol className="space-y-2">
                {shown.matches.map((m, i) => m.round === round && (
                  <li key={i} className="rounded-sm bg-plate/60 px-3 py-2">
                    {([0, 1] as const).map((side) => {
                      const seed = m.seeds?.[side];
                      if (seed === undefined) return <p key={side} className="py-1 text-dim">To be decided</p>;
                      const round = m.result?.rounds[side];
                      return (
                        <p key={side} className={`flex justify-between gap-2 py-1 ${m.result ? (m.result.winner === seed ? 'font-semibold text-gold' : 'text-dim') : ''}`}>
                          <span className="truncate"><span className="text-dim">{seed}</span> {seedPlayer(derby, seed).name}</span>
                          {round && <span className="num text-lg">{round.homers}{round.swingOff !== null && ` (${round.swingOff})`}</span>}
                        </p>
                      );
                    })}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Matchup({ derby, match, onSettled }: { derby: Derby; match: number; onSettled: () => void }) {
  const { seeds, result } = derby.matches[match]!;
  const rounds = result!.rounds;
  const total = rounds[0].swings.length + rounds[1].swings.length;
  const [step, setStep] = useState(0);
  const done = step >= total;
  useEffect(() => {
    if (done) { onSettled(); return; }
    const timer = setTimeout(() => setStep((s) => s + 1), 130);
    return () => clearTimeout(timer);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- onSettled only needs to run once
  }, [step, done]);
  const seen = (side: 0 | 1) => (side === 0 ? Math.min(step, rounds[0].swings.length) : Math.max(0, step - rounds[0].swings.length));
  return (
    <div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {([0, 1] as const).map((side) => <Hitter key={side} player={seedPlayer(derby, seeds![side])} round={rounds[side]} seen={seen(side)} park={derby.stadium} won={done && result!.winner === seeds![side]} />)}
      </div>
      {!done && <button className="btn btn-line mt-3" onClick={() => setStep(total)}>Skip to the result</button>}
    </div>
  );
}

function Hitter({ player, round, seen, park, won }: { player: Player; round: Round; seen: number; park: string; won: boolean }) {
  const homers = round.swings.slice(0, seen).flatMap((s) => (s.homer ? [s.homer] : []));
  const last = homers.at(-1);
  const over = seen >= round.swings.length;
  return (
    <section aria-label={player.name} className={`rounded-md bg-panel p-3 ring-1 ${won ? 'ring-2 ring-gold' : 'ring-rail'}`}>
      <div className="flex items-center gap-3">
        <Portrait player={player} size={48} />
        <div className="min-w-0 flex-1"><h2 className="truncate text-2xl">{player.name}</h2><p className="text-base text-dim">{last ? `Longest ${Math.max(...homers.map((h) => h.distance))} ft` : 'Stepping in'}{over && round.bonus && ', earned bonus time'}{over && round.swingOff !== null && `, ${round.swingOff} in the swing-off`}</p></div>
        <span className="plate size-16 text-5xl" aria-label={`${homers.length} homers`}>{homers.length}</span>
      </div>
      <Ballpark stadium={getStadium(park)} className="mt-2 w-full" top={530}>
        {homers.map((h, i) => {
          const p = polar(h.distance, h.angle);
          const latest = i === homers.length - 1 && !over;
          return <g key={i}>{latest && <path d={`M0 0Q${p.x * 0.35} ${p.y * 0.95} ${p.x} ${p.y}`} fill="none" stroke="var(--color-gold)" strokeWidth="4" />}<circle cx={p.x} cy={p.y} r={latest ? 12 : 8} fill={h.distance >= 440 ? 'var(--color-gold)' : '#fbf5e6'} stroke="#14273c" strokeWidth="2" /></g>;
        })}
      </Ballpark>
    </section>
  );
}
