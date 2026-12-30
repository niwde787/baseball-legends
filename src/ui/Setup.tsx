import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowLeftRight, ArrowUp, GripVertical, Plus, X } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { getPlayer } from '../engine/data/players';
import { getStadium, stadiums } from '../engine/data/stadiums';
import { identities } from '../engine/data/teams';
import { createRng, randomSeed } from '../engine/rng';
import { careerAverage, careerEra, formatRate } from '../engine/stats';
import {
  assign, battingRating, canAdd, fillTeam, isComplete, isPitcherSlot, pitchingRating, PRESETS, remove, rosterIds, slotRating, suggestOrder, teamProblems, teamRating,
} from '../engine/teams';
import { FIELD_SLOTS, RELIEF_SLOTS, STARTER_SLOTS, type Player, type Slot, type Team } from '../engine/types';
import { useGame, type Mode } from '../store/game';
import { Badge, ParkPhoto, Portrait } from './art';
import { Ballpark } from './Ballpark';
import { Tabs } from './bits';
import { PlayerPicker } from './PlayerPicker';
import { goStep, STEPS, useStep, type Step } from './route';

export const SLOT_NAMES: Record<Slot, string> = {
  C: 'Catcher', '1B': 'First base', '2B': 'Second base', '3B': 'Third base', SS: 'Shortstop', LF: 'Left field', CF: 'Center field', RF: 'Right field', DH: 'Designated hitter',
  SP1: 'Starter 1', SP2: 'Starter 2', SP3: 'Starter 3', SP4: 'Starter 4', SP5: 'Starter 5', SP6: 'Starter 6',
  RP1: 'Long relief', RP2: 'Middle relief', RP3: 'Middle relief', RP4: 'Setup', RP5: 'Setup', CP1: 'Closer',
};
const COPY: Record<Mode, { title: string; action: string }> = {
  game: { title: 'Set up your game', action: 'Play ball' },
  series: { title: 'Set up your series', action: 'Start the series' },
  season: { title: 'Build your club', action: 'Start the season' },
};
const STEP_NAMES: Record<Step, string> = { lineup: 'Lineup', order: 'Batting order', rotation: 'Rotation', bullpen: 'Bullpen', ballpark: 'Ballpark' };
const STEP_SLOTS: Record<Step, readonly Slot[]> = { lineup: FIELD_SLOTS, order: [], rotation: STARTER_SLOTS, bullpen: RELIEF_SLOTS, ballpark: [] };
export const batLine = (p: Player) => `${formatRate(careerAverage(p.batting!))} AVG, ${p.batting!.hr} HR`;
export const armLine = (p: Player) => `${careerEra(p.pitching!).toFixed(2)} ERA, ${p.pitching!.w}-${p.pitching!.l}${p.pitching!.sv >= 50 ? `, ${p.pitching!.sv} SV` : ''}`;
const NOBODY: Team = { name: '', roster: {}, order: [], stadium: '' };

const missing = (team: Team, step: Step) => STEP_SLOTS[step].filter((s) => team.roster[s] === undefined).length;

export function Setup() {
  const { mode, teams, setTeam, swapTeams, playGame, startSeries, startSeason } = useGame();
  const step = useStep();
  const [shown, setShown] = useState<'0' | '1'>('0');
  const solo = mode === 'season';
  const sides = solo ? [0] as const : [0, 1] as const;
  const roles = mode === 'game' ? ['Away', 'Home'] : ['Home field', 'Challenger'];
  const used = sides.map((i) => teams[i]);
  const waiting = used.filter((t) => !isComplete(t));
  const start = { game: playGame, series: startSeries, season: startSeason }[mode];
  const at = STEPS.indexOf(step);
  const next = STEPS[at + 1];
  // One game is played in one park, so that screen only asks once.
  const onePark = step === 'ballpark' && (mode === 'game' || solo);
  const parkSide = mode === 'game' ? 1 : 0;

  const status = waiting.length > 0
    ? waiting.map((t) => `${t.name || 'Unnamed team'}: ${teamProblems(t).join(' and ')} to go.`).join(' ')
    : next ? 'Both sides are ready.' : mode === 'series' ? `${teams[0].name} host games 1, 2, 6 and 7.` : solo ? 'Nine rivals, 90 games, then a championship.' : `${teams[0].name} at ${teams[1].name}, ${teams[1].stadium}.`;

  return (
    <div className="pb-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl text-dim">{COPY[mode].title}</h1>
        {!solo && step === 'lineup' && <button className="btn btn-line min-h-10 px-3.5" onClick={swapTeams}><ArrowLeftRight className="size-5" aria-hidden />Swap sides</button>}
      </div>

      <nav aria-label="Setup steps" className="mb-6">
        <ol className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {STEPS.map((s, i) => {
            const gaps = used.reduce((sum, t) => sum + missing(t, s), 0);
            return (
              <li key={s}>
                <button aria-current={s === step ? 'step' : undefined} onClick={() => goStep(s)} className="group block w-full rounded-md pt-1 pb-1 text-left" aria-label={`${STEP_NAMES[s]}${gaps ? `, ${gaps} to choose` : ''}`}>
                  <span className={`block h-1.5 rounded-full transition-colors ${s === step ? 'bg-stitch' : i < at ? 'bg-chalk/60' : 'bg-chalk/15 group-hover:bg-chalk/30'}`} />
                  <span className={`mt-2 block text-xs leading-tight font-semibold sm:text-base ${s === step ? '' : 'text-dim'}`}>{STEP_NAMES[s]}{gaps > 0 && <span className="text-gold"> {gaps} open</span>}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <h2 className="mb-4 text-4xl sm:text-5xl">{step === 'ballpark' && mode === 'series' ? 'Ballparks' : STEP_NAMES[step]}</h2>

      {onePark ? <ParkGallery team={teams[parkSide]} onChange={(stadium) => setTeam(parkSide, { ...teams[parkSide], stadium })} /> : (
        <>
          {!solo && (
            <div className="mb-4 lg:hidden">
              <Tabs label="Team" value={shown} onChange={setShown} tabs={teams.map((t, i) => ({ id: String(i) as '0' | '1', label: `${roles[i]}: ${t.name || 'Unnamed'}` }))} />
            </div>
          )}
          <div className={solo ? 'mx-auto max-w-2xl' : 'grid grid-cols-1 items-start gap-5 lg:grid-cols-2'}>
            {sides.map((i) => (
              <div key={i} className={`min-w-0 ${!solo && shown !== String(i) ? 'hidden lg:block' : ''}`}>
                <TeamPanel single={mode === 'game'} step={step} team={teams[i]} role={solo ? 'Your club' : roles[i]!} taken={solo ? NOBODY : teams[i === 0 ? 1 : 0]} onChange={(t) => setTeam(i, t)} />
              </div>
            ))}
          </div>
        </>
      )}

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-rail bg-board/85 backdrop-blur-xl px-4 pt-3 pb-(--dock-gap)">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <p className={`min-w-0 flex-1 text-sm leading-tight text-dim sm:text-base ${next && waiting.length === 0 ? 'max-sm:sr-only' : ''}`} role="status">{solo && next && waiting.length === 0 ? 'Your club is ready.' : status}</p>
          {at > 0 && <button className="btn btn-line shrink-0" onClick={() => goStep(STEPS[at - 1]!)}>Back</button>}
          {next
            ? <button className="btn btn-main min-w-36 shrink-0 text-lg max-sm:flex-1" onClick={() => goStep(next)}>Next: {STEP_NAMES[next].toLowerCase()}</button>
            : <button className="btn btn-main min-w-36 shrink-0 text-lg" disabled={waiting.length > 0} onClick={start}>{COPY[mode].action}</button>}
        </div>
      </div>
    </div>
  );
}

function TeamPanel({ single, step, team, role, taken: rival, onChange }: { single: boolean; step: Step; team: Team; role: string; taken: Team; onChange: (team: Team) => void }) {
  const [slot, setSlot] = useState<Slot | null>(null);
  const [picked, setPicked] = useState<{ id: string; roster: Team['roster'] } | null>(null);
  // It stays marked until someone on the roster changes.
  const quick = picked?.roster === team.roster ? picked : null;
  const taken = useMemo(() => rosterIds(rival), [rival]);
  const rating = teamRating(team);
  const slots = STEP_SLOTS[step];
  const open = missing(team, step);
  const blank: Team = { ...team, roster: {}, order: [] };
  const fill = (base: Team, style: 'best' | 'random', eras?: (typeof PRESETS)[number]['eras']) => fillTeam(base, { rng: createRng(randomSeed()), taken, style, ...(eras ? { eras } : {}) });
  /** Fills this screen's spots only, and leaves the other screens as they are. */
  const fillHere = (base: Team) => {
    const full = fill(base, 'best');
    onChange(slots.reduce((t, s) => (t.roster[s] === undefined && full.roster[s] !== undefined ? assign(t, s, full.roster[s]) : t), base));
  };
  const clearHere = () => onChange(slots.reduce((t, s) => remove(t, s), team));

  const allowed = useCallback((p: Player) => slot !== null && !taken.has(p.id) && team.roster[slot] !== p.id && canAdd(team, p, slot), [slot, taken, team]);
  const arm = slot !== null && isPitcherSlot(slot);
  const rate = useCallback((p: Player) => (arm ? pitchingRating(p.id) : battingRating(p.id)), [arm]);

  return (
    <section aria-label={role} className="rounded-2xl glass p-3 sm:p-4">
      <div className="mb-4 flex items-center gap-3">
        <Badge name={team.name} size={52} />
        <label className="min-w-0 flex-1">
          <span className="block text-base text-dim">{role}</span>
          <input className="num w-full rounded-sm bg-transparent text-3xl leading-tight underline decoration-chalk/25 decoration-2 underline-offset-4 hover:decoration-chalk/60" value={team.name} maxLength={18} aria-label={`${role} team name`} onChange={(e) => onChange({ ...team, name: e.target.value })} />
        </label>
        <dl className="flex gap-3 text-center">
          {([['Bats', rating.bats], ['Arms', rating.arms]] as const).map(([label, value]) => <div key={label}><dd className="num text-3xl leading-none">{value || '-'}</dd><dt className="text-base text-dim">{label}</dt></div>)}
        </dl>
      </div>

      {step === 'lineup' && (
        <div className="mb-4">
          <p className="mb-2 text-dim">Pick a team, or type your own name above.</p>
          <div className="mb-4 grid grid-cols-5 gap-1.5" role="group" aria-label="Teams">
            {identities.map(({ name }) => (
              <button key={name} aria-label={name} title={name} aria-pressed={name === team.name} disabled={name === rival.name} onClick={() => onChange({ ...team, name })} className="grid place-items-center rounded-xl bg-plate/80 py-2 ring-inset transition-colors hover:bg-[#1b2b52] aria-pressed:bg-stitch/25 aria-pressed:ring-2 aria-pressed:ring-stitch disabled:opacity-25">
                <Badge name={name} size={44} />
              </button>
            ))}
          </div>
          <p className="mb-2 text-dim" role="status">{quick ? 'Ready. You can still change anyone below.' : 'Start from a full roster, or pick your own.'}</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Quick teams">
            {[...PRESETS, { id: 'random', label: 'Random', eras: undefined }].map(({ id, label, eras }) => (
              <button key={id} className="btn btn-line min-h-10 px-3.5" aria-pressed={quick?.id === id} onClick={() => { const next = fill(blank, eras ? 'best' : 'random', eras); setPicked({ id, roster: next.roster }); onChange(next); }}>{label}</button>
            ))}
          </div>
        </div>
      )}
      {slots.length > 0 && (
        <>
          {step === 'rotation' && <p className="mb-3 text-dim">{single ? 'One of these six starts, picked at random each game.' : 'They take turns starting, in this order.'}</p>}
          {step === 'bullpen' && <p className="mb-3 text-dim">Setup men get the 7th and 8th of a close game. The closer protects a late lead.</p>}
          <SlotGroup slots={slots} team={team} onOpen={setSlot} onRemove={(s) => onChange(remove(team, s))} />
          <div className="mt-3 flex flex-wrap gap-2">
            {open > 0 && <button className="btn min-h-10 bg-gold px-3.5 text-navy" onClick={() => fillHere(team)}>Fill {open} empty {open === 1 ? 'spot' : 'spots'}</button>}
            {open < slots.length && <button className="btn btn-line min-h-10 px-3.5" onClick={clearHere}>Clear {STEP_NAMES[step].toLowerCase()}</button>}
          </div>
        </>
      )}
      {step === 'order' && <BattingOrder team={team} onChange={(order) => onChange({ ...team, order })} />}
      {step === 'ballpark' && <ParkGallery team={team} compact onChange={(stadium) => onChange({ ...team, stadium })} />}

      {slot && (
        <PlayerPicker title={SLOT_NAMES[slot]} side={arm ? 'arm' : 'bat'} rating={rate} allowed={allowed} onClose={() => setSlot(null)} onPick={(p) => { onChange(assign(team, slot, p.id)); setSlot(null); }} />
      )}
    </section>
  );
}

function SlotGroup({ slots, team, onOpen, onRemove }: { slots: readonly Slot[]; team: Team; onOpen: (slot: Slot) => void; onRemove: (slot: Slot) => void }) {
  return (
    <ul className="divide-y divide-rail overflow-hidden rounded-xl bg-plate/70">
        {slots.map((slot) => {
          const id = team.roster[slot];
          const player = id === undefined ? null : getPlayer(id);
          return (
            <li key={slot} className="flex items-center">
              <button className="flex min-h-13 min-w-0 flex-1 items-center gap-3 px-2 py-1.5 text-left hover:bg-chalk/5" onClick={() => onOpen(slot)} aria-label={`${SLOT_NAMES[slot]}: ${player ? `${player.name}. Change` : 'empty. Choose a player'}`}>
                <span className="num w-11 shrink-0 text-lg text-dim">{slot === 'CP1' ? 'CL' : slot}</span>
                {player ? (
                  <>
                    <Portrait player={player} size={36} />
                    <span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-lg font-semibold">{player.name}</span><span className="block truncate text-sm text-dim">{isPitcherSlot(slot) ? armLine(player) : batLine(player)}</span></span>
                    <span className="num text-xl">{slotRating(player, slot)}</span>
                  </>
                ) : (
                  <><span className="grid size-9 place-items-center rounded-full border-2 border-dashed border-chalk/40"><Plus className="size-5" aria-hidden /></span><span className="text-dim">Choose {/^[aeiou]/i.test(SLOT_NAMES[slot]) ? 'an' : 'a'} {SLOT_NAMES[slot].toLowerCase().replace(/ \d$/, '')}</span></>
                )}
              </button>
              {player && <button className="btn size-11 px-0 text-dim hover:text-chalk" onClick={() => onRemove(slot)} aria-label={`Remove ${player.name}`}><X className="size-5" /></button>}
            </li>
          );
        })}
    </ul>
  );
}

function BattingOrder({ team, onChange }: { team: Team; onChange: (order: number[]) => void }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  if (team.order.length < 2) return <p className="py-4 text-dim">Choose your lineup first. Then you can set who bats where.</p>;
  const move = (from: number, to: number) => onChange(arrayMove(team.order, from, to));
  const drop = ({ active, over }: DragEndEvent) => { if (over && active.id !== over.id) move(team.order.indexOf(Number(active.id)), team.order.indexOf(Number(over.id))); };
  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-dim">Drag players, or use the arrows.</p>
        {team.order.length === 9 && <button className="btn btn-line min-h-10 shrink-0 px-3.5" onClick={() => onChange(suggestOrder(team))}>Suggest an order</button>}
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={drop}>
        <SortableContext items={team.order} strategy={verticalListSortingStrategy}>
          <ol className="divide-y divide-rail overflow-hidden rounded-xl bg-plate/70">
            {team.order.map((id, i) => <Batter key={id} id={id} index={i} last={i === team.order.length - 1} spot={FIELD_SLOTS.find((s) => team.roster[s] === id)} move={move} />)}
          </ol>
        </SortableContext>
      </DndContext>
    </>
  );
}

function Batter({ id, index, last, spot, move }: { id: number; index: number; last: boolean; spot: Slot | undefined; move: (from: number, to: number) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const player = getPlayer(id);
  const { name } = player;
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`flex min-h-12 items-center gap-2 pl-2 ${isDragging ? 'relative z-10 bg-rail' : ''}`}>
      <button className="grid size-11 touch-none place-items-center text-dim" aria-label={`Drag ${name}`} {...attributes} {...listeners}><GripVertical className="size-5" /></button>
      <span className="num w-5 text-xl text-dim">{index + 1}</span>
      <span className="min-w-0 flex-1 py-1.5 leading-tight"><span className="block truncate text-lg font-semibold">{name}</span><span className="block truncate text-sm text-dim">{spot && `${spot}, `}{batLine(player)}</span></span>
      <button className="btn size-11 px-0 text-dim hover:text-chalk" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={`Move ${name} up`}><ArrowUp className="size-5" /></button>
      <button className="btn size-11 px-0 text-dim hover:text-chalk" disabled={last} onClick={() => move(index, index + 1)} aria-label={`Move ${name} down`}><ArrowDown className="size-5" /></button>
    </li>
  );
}

function effect(factor: number): string {
  const percent = Math.round((factor - 1) * 100);
  return percent === 0 ? 'average' : `${percent > 0 ? '+' : '−'}${Math.abs(percent)}%`;
}

export function ParkFacts({ name }: { name: string }) {
  const { factors } = getStadium(name);
  return (
    <dl className="grid grid-cols-4 gap-2">
      {([['Homers', factors.hr], ['Triples', factors.triple], ['Doubles', factors.double], ['Singles', factors.single]] as const).map(([label, f]) => (
        <div key={label}><dt className="text-sm text-dim sm:text-base">{label}</dt><dd className="num text-lg sm:text-xl">{effect(f)}</dd></div>
      ))}
    </dl>
  );
}

/** Every park, drawn to the same scale from its real dimensions. */
function ParkGallery({ team, compact = false, onChange }: { team: Team; compact?: boolean; onChange: (name: string) => void }) {
  const chosen = getStadium(team.stadium);
  return (
    <div className={compact ? '' : 'grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]'}>
      <div className={compact ? 'mb-4' : 'glass rounded-2xl p-4 lg:sticky lg:top-4'} aria-live="polite">
        <p className="text-dim">{compact ? 'Home park' : `Home of the ${team.name}`}</p>
        <p className="num text-3xl leading-tight">{chosen.name}</p>
        <ParkPhoto stadium={chosen} />
        <Ballpark stadium={chosen} labels className="mt-3 w-full rounded-xl bg-linear-to-b from-[#0a1226] to-[#14285a]" />
        <div className="mt-3"><ParkFacts name={chosen.name} /></div>
      </div>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Choose a park">
        {stadiums.map((s) => (
          <li key={s.name}>
            <button aria-label={s.name} aria-pressed={s.name === chosen.name} onClick={() => onChange(s.name)} className="flex h-full w-full flex-col justify-between gap-2 rounded-xl bg-linear-to-b from-[#0a1226] to-[#14285a] p-3 text-left ring-1 ring-rail transition-shadow hover:ring-2 hover:ring-chalk/50 aria-pressed:ring-3 aria-pressed:ring-stitch">
              <Ballpark stadium={s} className="w-full" />
              <span className="leading-tight font-semibold">{s.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
