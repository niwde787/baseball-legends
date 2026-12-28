import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowLeftRight, ArrowUp, GripVertical, Plus, X } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { getPlayer } from '../engine/data/players';
import { getStadium, stadiums } from '../engine/data/stadiums';
import { createRng, randomSeed } from '../engine/rng';
import {
  assign, battingRating, canAdd, emptySlots, fillTeam, isComplete, isPitcherSlot, pitchingRating, PRESETS, remove, rosterIds, slotRating, suggestOrder, teamProblems, teamRating,
} from '../engine/teams';
import { FIELD_SLOTS, RELIEF_SLOTS, STARTER_SLOTS, type Player, type Slot, type Team } from '../engine/types';
import { useGame, type Mode } from '../store/game';
import { Badge, Ballpark, ParkPhoto, Portrait } from './art';
import { Tabs } from './bits';
import { PlayerPicker } from './PlayerPicker';

const SLOT_NAMES: Record<Slot, string> = {
  C: 'Catcher', '1B': 'First base', '2B': 'Second base', '3B': 'Third base', SS: 'Shortstop', LF: 'Left field', CF: 'Center field', RF: 'Right field', DH: 'Designated hitter',
  SP1: 'Starter 1', SP2: 'Starter 2', SP3: 'Starter 3', SP4: 'Starter 4', SP5: 'Starter 5', SP6: 'Starter 6',
  RP1: 'Long relief', RP2: 'Middle relief', RP3: 'Middle relief', RP4: 'Setup', RP5: 'Setup', CP1: 'Closer',
};
const COPY: Record<Mode, { title: string; action: string }> = {
  game: { title: 'Set up your game', action: 'Play ball' },
  series: { title: 'Set up your series', action: 'Start the series' },
  season: { title: 'Build your club', action: 'Start the season' },
};

export function Setup() {
  const { mode, teams, setTeam, swapTeams, playGame, startSeries, startSeason } = useGame();
  const [shown, setShown] = useState<'0' | '1'>('0');
  const solo = mode === 'season';
  const roles = mode === 'game' ? ['Away', 'Home'] : ['Home field', 'Challenger'];
  const waiting = (solo ? [teams[0]] : teams).filter((t) => !isComplete(t));
  const start = { game: playGame, series: startSeries, season: startSeason }[mode];

  return (
    <div className="pb-32">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl">{COPY[mode].title}</h1>
        {!solo && <button className="btn btn-line" onClick={swapTeams}><ArrowLeftRight className="size-5" aria-hidden />Swap sides</button>}
      </div>
      {!solo && (
        <div className="mb-4 lg:hidden">
          <Tabs label="Team" value={shown} onChange={setShown} tabs={teams.map((t, i) => ({ id: String(i) as '0' | '1', label: `${roles[i]}: ${t.name || 'Unnamed'}` }))} />
        </div>
      )}
      <div className={solo ? 'mx-auto max-w-2xl' : 'grid grid-cols-1 items-start gap-5 lg:grid-cols-2'}>
        {(solo ? [0] as const : [0, 1] as const).map((i) => (
          <div key={i} className={`min-w-0 ${!solo && shown !== String(i) ? 'hidden lg:block' : ''}`}>
            <TeamPanel team={teams[i]} role={solo ? 'Your club' : roles[i]!} taken={solo ? NOBODY : teams[i === 0 ? 1 : 0]} onChange={(t) => setTeam(i, t)} />
          </div>
        ))}
      </div>
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-rail bg-board/85 backdrop-blur-xl px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <p className="text-base leading-tight text-dim" role="status">
            {waiting.length === 0
              ? mode === 'series' ? `${teams[0].name} host games 1, 2, 6 and 7.` : solo ? 'Nine rivals, 90 games, then a championship.' : `At ${teams[1].stadium}.`
              : waiting.map((t) => `${t.name || 'Unnamed team'}: ${teamProblems(t).join(' and ')} to go.`).join(' ')}
          </p>
          <button className="btn btn-main min-w-36 shrink-0 text-lg" disabled={waiting.length > 0} onClick={start}>{COPY[mode].action}</button>
        </div>
      </div>
    </div>
  );
}

const NOBODY: Team = { name: '', roster: {}, order: [], stadium: '' };

function TeamPanel({ team, role, taken: rival, onChange }: { team: Team; role: string; taken: Team; onChange: (team: Team) => void }) {
  const [slot, setSlot] = useState<Slot | null>(null);
  const taken = useMemo(() => rosterIds(rival), [rival]);
  const rating = teamRating(team);
  const open = emptySlots(team).length;
  const fill = (base: Team, style: 'best' | 'random', eras?: (typeof PRESETS)[number]['eras']) =>
    onChange(fillTeam(base, { rng: createRng(randomSeed()), taken, style, ...(eras ? { eras } : {}) }));
  const blank: Team = { ...team, roster: {}, order: [] };

  const allowed = useCallback((p: Player) => slot !== null && !taken.has(p.id) && team.roster[slot] !== p.id && canAdd(team, p, slot), [slot, taken, team]);
  const arm = slot !== null && isPitcherSlot(slot);
  const rate = useCallback((p: Player) => (arm ? pitchingRating(p.id) : battingRating(p.id)), [arm]);

  return (
    <section aria-label={role} className="rounded-2xl glass p-3 sm:p-4">
      <div className="flex items-center gap-3">
        <Badge name={team.name} size={52} />
        <label className="min-w-0 flex-1">
          <span className="block text-base text-dim">{role}</span>
          <input className="num w-full rounded-sm bg-transparent text-3xl leading-tight underline decoration-chalk/25 decoration-2 underline-offset-4 hover:decoration-chalk/60" value={team.name} maxLength={18} aria-label={`${role} team name`} onChange={(e) => onChange({ ...team, name: e.target.value })} />
        </label>
        <dl className="flex gap-3 text-center">
          {([['Bats', rating.bats], ['Arms', rating.arms]] as const).map(([label, value]) => <div key={label}><dd className="num text-3xl leading-none">{value || '-'}</dd><dt className="text-base text-dim">{label}</dt></div>)}
        </dl>
      </div>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Quick teams">
        {PRESETS.map((p) => <button key={p.id} className="btn btn-line min-h-10 px-3.5" onClick={() => fill(blank, 'best', p.eras)}>{p.label}</button>)}
        <button className="btn btn-line min-h-10 px-3.5" onClick={() => fill(blank, 'random')}>Random</button>
        {open > 0 && open < 21 && <button className="btn min-h-10 bg-gold px-3.5 text-navy" onClick={() => fill(team, 'best')}>Fill {open} empty {open === 1 ? 'spot' : 'spots'}</button>}
        {open < 21 && <button className="btn btn-line min-h-10 px-3.5" onClick={() => onChange(blank)}>Clear</button>}
      </div>

      <SlotGroup title="Lineup" slots={FIELD_SLOTS} team={team} onOpen={setSlot} onRemove={(s) => onChange(remove(team, s))} />
      <SlotGroup title="Rotation" slots={STARTER_SLOTS} team={team} onOpen={setSlot} onRemove={(s) => onChange(remove(team, s))} />
      <SlotGroup title="Bullpen" slots={RELIEF_SLOTS} team={team} onOpen={setSlot} onRemove={(s) => onChange(remove(team, s))} />
      <BattingOrder team={team} onChange={(order) => onChange({ ...team, order })} />
      <ParkPicker team={team} onChange={(stadium) => onChange({ ...team, stadium })} />

      {slot && (
        <PlayerPicker title={SLOT_NAMES[slot]} side={arm ? 'arm' : 'bat'} rating={rate} allowed={allowed} onClose={() => setSlot(null)} onPick={(p) => { onChange(assign(team, slot, p.id)); setSlot(null); }} />
      )}
    </section>
  );
}

function SlotGroup({ title, slots, team, onOpen, onRemove }: { title: string; slots: readonly Slot[]; team: Team; onOpen: (slot: Slot) => void; onRemove: (slot: Slot) => void }) {
  return (
    <>
      <h2 className="mt-5 mb-2 text-xl">{title}</h2>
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
                    <span className="min-w-0 flex-1 truncate text-lg font-semibold">{player.name}</span>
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
    </>
  );
}

function BattingOrder({ team, onChange }: { team: Team; onChange: (order: number[]) => void }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  if (team.order.length < 2) return null;
  const move = (from: number, to: number) => onChange(arrayMove(team.order, from, to));
  const drop = ({ active, over }: DragEndEvent) => { if (over && active.id !== over.id) move(team.order.indexOf(Number(active.id)), team.order.indexOf(Number(over.id))); };
  return (
    <>
      <div className="mt-5 mb-2 flex items-center justify-between gap-2">
        <h2 className="text-xl">Batting order</h2>
        {team.order.length === 9 && <button className="btn btn-line min-h-10 px-3.5" onClick={() => onChange(suggestOrder(team))}>Suggest an order</button>}
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={drop}>
        <SortableContext items={team.order} strategy={verticalListSortingStrategy}>
          <ol className="divide-y divide-rail overflow-hidden rounded-xl bg-plate/70">
            {team.order.map((id, i) => <Batter key={id} id={id} index={i} last={i === team.order.length - 1} move={move} />)}
          </ol>
        </SortableContext>
      </DndContext>
    </>
  );
}

function Batter({ id, index, last, move }: { id: number; index: number; last: boolean; move: (from: number, to: number) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const { name } = getPlayer(id);
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`flex min-h-12 items-center gap-2 pl-2 ${isDragging ? 'relative z-10 bg-rail' : ''}`}>
      <button className="grid size-11 touch-none place-items-center text-dim" aria-label={`Drag ${name}`} {...attributes} {...listeners}><GripVertical className="size-5" /></button>
      <span className="num w-5 text-xl text-dim">{index + 1}</span>
      <span className="min-w-0 flex-1 truncate text-lg font-semibold">{name}</span>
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
    <dl className="grid gap-1 sm:grid-cols-2 sm:gap-x-4">
      {([['Homers', factors.hr], ['Triples', factors.triple], ['Doubles', factors.double], ['Singles', factors.single]] as const).map(([label, f]) => (
        <div key={label} className="flex items-baseline justify-between gap-2 sm:block"><dt className="text-dim">{label}</dt><dd className="num text-xl">{effect(f)}</dd></div>
      ))}
    </dl>
  );
}

function ParkPicker({ team, onChange }: { team: Team; onChange: (name: string) => void }) {
  return (
    <>
      <h2 className="mt-5 mb-2 text-xl">Home park</h2>
      <select className="field text-lg font-semibold" aria-label="Home park" value={team.stadium} onChange={(e) => onChange(e.target.value)}>
        {stadiums.map((s) => <option key={s.name}>{s.name}</option>)}
      </select>
      <ParkPhoto stadium={getStadium(team.stadium)} />
      <div className="mt-3 grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-center gap-4">
        <Ballpark stadium={getStadium(team.stadium)} labels className="w-full" />
        <ParkFacts name={team.stadium} />
      </div>
    </>
  );
}
