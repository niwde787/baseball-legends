import { Shuffle } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getPlayer } from '../engine/data/players';
import { getStadium, stadiums } from '../engine/data/stadiums';
import { bonusDistance, champion, createDerby, DERBY_SIZES, derbyPool, MIN_HOMERS, nextMatch, playMatch, randomField, seedPlayer, type Derby, type DerbyRound, type DerbySize, type Homer, type Round } from '../engine/derby';
import { createRng, randomSeed } from '../engine/rng';
import { battingRating } from '../engine/teams';
import type { Player, Stadium } from '../engine/types';
import { Ballpark, polar, Portrait } from './art';
import { TAGS, type FlightView, type Tag, type TagSpots } from './flightView';
import { MvpCard } from './LiveGame';
import { PlayerPicker } from './PlayerPicker';

const ROUND_NAMES: Record<DerbyRound, string> = { duel: 'Head to head', playIn: 'Play-in', quarter: 'Quarterfinal', semi: 'Semifinal', final: 'Final' };
const SIZE_NOTES: Record<DerbySize, string> = {
  2: 'Two hitters, three minutes each. Most homers wins.',
  8: 'Eight hitters in a bracket. Three minutes each, two in the final.',
  10: 'Ten hitters in a bracket. The bottom four play in, then three minutes each, two in the final.',
};
const HOW_MANY = ['', 'one round', 'two rounds', 'three rounds', 'four rounds'];
const poolIds = new Set(derbyPool.map((p) => p.id));
const rate = (p: Player) => battingRating(p.id);

export function DerbyScreen() {
  const [field, setField] = useState(() => randomField(createRng(randomSeed())));
  const size = field.length as DerbySize;
  const [park, setPark] = useState('Yankee Stadium');
  const [derby, setDerby] = useState<Derby | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  if (derby) return <DerbyRun derby={derby} onChange={setDerby} onQuit={() => setDerby(null)} />;
  return (
    <div className="space-y-5">
      <div><h1 className="text-4xl">Home run derby</h1><p className="mt-1 max-w-prose text-dim">For hitters with at least {MIN_HOMERS} career homers. Two shots of {bonusDistance(getStadium(park))} feet or more earn 30 bonus seconds.</p></div>
      <div>
        <div role="group" aria-label="Number of players" className="chips w-fit">
          {DERBY_SIZES.map((n) => <button key={n} className="chip" aria-pressed={n === size} onClick={() => setField(randomField(createRng(randomSeed()), n, field))}>{n} players</button>)}
        </div>
        <p className="mt-2 text-dim">{SIZE_NOTES[size]}</p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {field.map((id, i) => (
          <li key={id}><button className="glass flex w-full items-center gap-3 rounded-sm p-2 text-left hover:bg-chalk/10" onClick={() => setEditing(i)}><Portrait player={getPlayer(id)} size={48} /><span className="flex-1"><span className="num block text-xl leading-tight">{getPlayer(id).name}</span><span className="text-dim">{getPlayer(id).batting!.hr} career homers</span></span><span className="text-base underline underline-offset-4">Change</span></button></li>
        ))}
      </ul>
      <label className="block max-w-md"><span className="mb-1 block text-dim">Ballpark</span><select className="field" value={park} onChange={(e) => setPark(e.target.value)}>{stadiums.map((s) => <option key={s.name}>{s.name}</option>)}</select></label>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-main" onClick={() => setDerby(createDerby(field, park))}>Start the derby</button>
        <button className="btn btn-line" onClick={() => setField(randomField(createRng(randomSeed()), size))}><Shuffle className="size-5" aria-hidden />New hitters</button>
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
  const names = (match: number) => derby.matches[match]!.seeds.map((s) => seedPlayer(derby, s!).name).join(' vs. ');
  const run = winner === null ? [] : derby.matches.filter((m) => m.seeds.includes(winner));
  const roundsHere = [...new Set(derby.matches.map((m) => m.round))];

  return (
    <div className="space-y-5">
      <h1 className="text-4xl">{winner !== null ? `${seedPlayer(derby, winner).name} wins the derby` : current ? ROUND_NAMES[current.round] : 'Home run derby'}</h1>
      {winner !== null && <MvpCard title={`Champion, ${derby.stadium}`} playerId={seedPlayer(derby, winner).id} detail={`${run.reduce((t, m) => t + m.result!.rounds[m.seeds.indexOf(winner)]!.homers, 0)} homers in ${HOW_MANY[run.length]}`} />}
      {current?.result && <Matchup key={watching} derby={derby} match={watching!} onSettled={() => setSettled(true)} />}
      <div className="flex flex-wrap gap-2">
        {next >= 0 && <button className="btn btn-main max-w-full" disabled={!settled} onClick={play}>{watching === null ? 'Start' : 'Next'}: {names(next)}</button>}
        <button className={`btn ${next < 0 && settled ? 'btn-main' : 'btn-line'}`} onClick={onQuit}>New derby</button>
      </div>
      {roundsHere.length > 1 && <section aria-label="Bracket">
        <h2 className="mb-2 text-2xl">Bracket</h2>
        <div className={`grid grid-cols-1 gap-4 ${roundsHere.length > 3 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'md:grid-cols-3'}`}>
          {roundsHere.map((round) => (
            <div key={round}>
              <h3 className="mb-2 text-lg text-dim">{ROUND_NAMES[round]}{(round === 'quarter' || round === 'semi') && 's'}</h3>
              <ol className="space-y-2">
                {shown.matches.map((m, i) => m.round === round && (
                  <li key={i} className="rounded-xl bg-plate/70 px-3 py-2">
                    {([0, 1] as const).map((side) => {
                      const seed = m.seeds[side];
                      if (seed === null) return <p key={side} className="py-1 text-dim">To be decided</p>;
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
      </section>}
    </div>
  );
}

const lastName = (name: string) => { const parts = name.split(' '); return /^(Jr\.|Sr\.|II|III)$/.test(parts.at(-1)!) ? parts.slice(-2).join(' ') : parts.at(-1)!; };

/** One thing that happens on screen: a swing, or a long look at a hitter's longest. */
interface Beat { side: 0 | 1; swing: number; full: boolean }
const longestSwing = (round: Round) => round.swings.reduce((best, s, i) => ((s.homer?.distance ?? 0) > (round.swings[best]?.homer?.distance ?? 0) ? i : best), 0);

function Matchup({ derby, match, onSettled }: { derby: Derby; match: number; onSettled: () => void }) {
  const { result } = derby.matches[match]!;
  const seeds = derby.matches[match]!.seeds as [number, number];
  const { rounds, winner } = result!;
  const stadium = getStadium(derby.stadium);
  const beats = useMemo(() => ([0, 1] as const).flatMap((side): Beat[] => [
    ...rounds[side].swings.map((_, swing) => ({ side, swing, full: false })),
    ...(rounds[side].homers ? [{ side, swing: longestSwing(rounds[side]), full: true }] : []),
  ]), [rounds]);
  const [step, setStep] = useState(0);
  const stage = useRef<HTMLElement>(null);
  const [picked, setPicked] = useState<{ side: 0 | 1; swing: number } | null>(null);
  const done = step >= beats.length;
  const beat = beats[Math.min(step, beats.length - 1)]!;
  const winningSide = seeds[0] === winner ? 0 : 1;

  useEffect(() => {
    if (done) { onSettled(); return; }
    const homer = rounds[beat.side].swings[beat.swing]!.homer;
    const timer = setTimeout(() => setStep((s) => s + 1), beat.full ? 6200 : homer ? 440 : 110);
    return () => clearTimeout(timer);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- onSettled only needs to run once
  }, [step, done]);

  const seen = (side: 0 | 1) => (done ? rounds[side].swings.length : beat.side === side ? beat.swing + 1 : beat.side > side ? rounds[side].swings.length : 0);
  // A long look comes after the round, so its hitter has already taken every swing.
  const count = (side: 0 | 1) => rounds[side].swings.slice(0, !done && beat.side === side && beat.full ? undefined : seen(side)).filter((s) => s.homer).length;
  const side = done ? (picked?.side ?? winningSide) : beat.side;
  const swing = done ? (picked?.swing ?? longestSwing(rounds[side])) : beat.swing;
  const full = done || beat.full;
  const shown = rounds[side].swings[swing]!.homer;

  return (
    <div>
      <section ref={stage} aria-label="Home run view" className="relative scroll-mt-3 overflow-hidden rounded-2xl bg-linear-to-b from-[#0a1226] to-[#122451] ring-1 ring-rail">
        <div className="grid grid-cols-2 gap-px border-b border-rail bg-rail">
          {([0, 1] as const).map((s) => {
            const player = seedPlayer(derby, seeds[s]);
            const active = s === side;
            return (
              <div key={s} className={`flex min-w-0 items-center gap-1.5 bg-panel px-2 py-2 sm:gap-3 sm:px-4 ${s ? 'flex-row-reverse text-right' : ''} ${done && winner !== seeds[s] ? 'opacity-60' : ''}`}>
                <Portrait player={player} size={38} />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-base leading-tight max-sm:tracking-tight max-sm:[font-stretch:78%] sm:text-xl"><span className="max-sm:sr-only">{player.name}</span><span aria-hidden className="sm:hidden">{lastName(player.name)}</span></h2>
                  <p className="truncate text-sm text-dim">{done ? (winner === seeds[s] ? 'Winner' : 'Out') : active ? 'At bat' : seen(s) ? 'Finished' : 'On deck'}</p>
                </div>
                <span className={`num text-3xl leading-none sm:text-6xl ${done && winner === seeds[s] ? 'text-gold' : ''}`} aria-label={`${count(s)} homers`}>{count(s)}</span>
              </div>
            );
          })}
        </div>
        <FlightStage key={derby.stadium} stadium={stadium} homer={shown} full={full} side={side} shots={rounds[side].swings.slice(0, seen(side)).flatMap((s) => (s.homer ? [s.homer] : []))} />
        <p className="pointer-events-none absolute top-[4.75rem] left-3 text-sm text-dim sm:top-24 sm:left-4 sm:text-base"><span className="num block text-lg text-chalk sm:text-2xl">{derby.stadium}</span>{!full ? 'Round in progress' : swing === longestSwing(rounds[side]) ? 'Longest of the round' : 'Replay'}</p>
      </section>
      {done && rounds[0].swingOff !== null && <p className="mt-3 font-semibold">Tied at {rounds[0].homers}. {seedPlayer(derby, winner).name} won the swing-off, {rounds[winningSide].swingOff} to {rounds[winningSide === 0 ? 1 : 0].swingOff}.</p>}
      {full && shown && <Summary homer={shown} name={seedPlayer(derby, seeds[side]).name} />}
      {!done && <button className="btn btn-line mt-3" onClick={() => setStep(beats.length)}>Skip to the result</button>}
      {done && (
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {([0, 1] as const).map((s) => <Shots key={s} name={seedPlayer(derby, seeds[s]).name} round={rounds[s]} mark={bonusDistance(stadium)} picked={s === side ? swing : null} onPick={(n) => { setPicked({ side: s, swing: n }); stage.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }} />)}
        </div>
      )}
    </div>
  );
}

/** The numbers in a sentence, for anyone who can't see the picture. */
function Summary({ homer: h, name }: { homer: Homer; name: string }) {
  return <p className="mt-3 max-w-prose text-dim" aria-live="polite"><span className="font-semibold text-chalk">{name}, {h.distance} feet.</span> Off the bat at {h.exitVelocity.toFixed(1)} mph and {Math.round(h.launchAngle)} degrees, {h.height} feet at its peak, {h.time.toFixed(1)} seconds in the air. It cleared the {h.wall.height}-foot wall by {Math.max(1, Math.round(h.wall.over))} {Math.round(h.wall.over) <= 1 ? 'foot' : 'feet'}.</p>;
}

/** Every homer of a round. Tapping one replays it. */
function Shots({ name, round, mark, picked, onPick }: { name: string; round: Round; mark: number; picked: number | null; onPick: (swing: number) => void }) {
  return (
    <section aria-label={`${name}, all home runs`}>
      <h3 className="text-lg">{name}</h3>
      <p className="mb-2 text-dim">{round.homers ? 'Tap a distance to replay it.' : 'No homers.'}{round.bonus && ' Earned bonus time.'}</p>
      <div className="flex flex-wrap gap-1.5">
        {round.swings.map((s, i) => s.homer && <button key={i} aria-pressed={picked === i} aria-label={`${s.homer.distance} feet`} onClick={() => onPick(i)} className={`num min-h-10 rounded-lg bg-plate/80 px-2.5 text-lg transition-colors hover:bg-[#1b2b52] aria-pressed:bg-stitch aria-pressed:text-white ${s.homer.distance >= mark ? 'text-gold' : ''}`}>{s.homer.distance}</button>)}
      </div>
    </section>
  );
}

const TAG_TEXT: Record<Tag, { label: string; value: (h: Homer) => string; unit: string; below: boolean }> = {
  speed: { label: 'Exit velocity', value: (h) => h.exitVelocity.toFixed(1), unit: 'mph', below: true },
  launch: { label: 'Launch angle', value: (h) => `${Math.round(h.launchAngle)}°`, unit: '', below: false },
  height: { label: 'Height', value: (h) => String(h.height), unit: 'ft', below: false },
  wall: { label: 'Wall', value: (h) => String(h.wall.distance), unit: 'ft', below: true },
  distance: { label: 'Distance', value: (h) => String(h.distance), unit: 'ft', below: false },
};

function FlightStage({ stadium, homer, full, side, shots }: { stadium: Stadium; homer: Homer | null; full: boolean; side: number; shots: Homer[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tags = useRef<Partial<Record<Tag, HTMLDivElement | null>>>({});
  const view = useRef<FlightView | null>(null);
  const [ready, setReady] = useState<'loading' | 'yes' | 'no'>('loading');

  useEffect(() => {
    let gone = false;
    const place = (spots: TagSpots) => {
      const box = canvas.current;
      if (!box) return;
      for (const tag of TAGS) {
        const el = tags.current[tag];
        if (!el) continue;
        const spot = spots[tag];
        el.style.visibility = spot ? 'visible' : 'hidden';
        el.dataset.up = spot ? 'yes' : 'no';
        if (!spot) continue;
        const half = el.offsetWidth / 2;
        const x = Math.min(box.clientWidth - half - 6, Math.max(half + 6, spot.x));
        const y = TAG_TEXT[tag].below ? spot.y + 12 : spot.y - el.offsetHeight - 12;
        el.style.transform = `translate(${x - half}px, ${Math.max(4, Math.min(box.clientHeight - el.offsetHeight - 4, y))}px)`;
        el.style.setProperty('--point', `${spot.x - x + half}px`);
      }
    };
    import('./flightView').then(({ FlightView }) => {
      if (gone || !canvas.current) return;
      view.current = new FlightView(canvas.current, stadium, matchMedia('(prefers-reduced-motion: reduce)').matches, place);
      setReady('yes');
    }).catch(() => { if (!gone) setReady('no'); });
    return () => { gone = true; view.current?.dispose(); view.current = null; };
  }, [stadium]);

  useEffect(() => { view.current?.clear(); }, [side, ready]);
  useEffect(() => { if (homer) view.current?.show(homer, full ? 'full' : 'quick'); }, [homer, full, ready]);

  if (ready === 'no') return <FlatStage stadium={stadium} shots={shots} />;
  return (
    <div className="relative aspect-[10/11] w-full sm:aspect-[16/9]">
      <canvas ref={canvas} role="img" aria-label={`Home runs at ${stadium.name}`} className="absolute inset-0 size-full" />
      {TAGS.map((tag) => {
        const { label, value, unit, below } = TAG_TEXT[tag];
        return (
          <div key={tag} ref={(el) => { tags.current[tag] = el; }} aria-hidden style={{ visibility: 'hidden' }} className="absolute top-0 left-0">
            <div className={`flight-tag ${tag === 'wall' ? 'bg-chalk text-navy' : tag === 'distance' ? 'bg-gold text-navy' : 'bg-stitch text-white'} ${below ? 'is-below' : ''}`}>
              <span className="block text-xs leading-tight whitespace-nowrap sm:text-sm">{label}</span>
              <span className="num block text-xl leading-none whitespace-nowrap sm:text-3xl">{homer ? value(homer) : ''}{unit && <span className="ml-0.5 text-sm sm:text-lg">{unit}</span>}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** For browsers without 3D: the same home runs on a flat drawing. */
const FlatStage = ({ stadium, shots }: { stadium: Stadium; shots: Homer[] }) => (
  <Ballpark stadium={stadium} className="mx-auto mt-10 w-full max-w-2xl p-3" top={530}>
    {shots.map((h, i) => { const p = polar(h.distance, h.angle); return <circle key={i} cx={p.x} cy={p.y} r={8} fill={h.distance >= bonusDistance(stadium) ? 'var(--color-gold)' : '#f6f8fd'} stroke="#14273c" strokeWidth="2" />; })}
  </Ballpark>
);
