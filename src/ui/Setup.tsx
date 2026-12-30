import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, GripVertical, Lock, Plus, X } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { getPlayer } from '../engine/data/players';
import { getStadium, PARK_GROUPS } from '../engine/data/stadiums';
import { identities } from '../engine/data/teams';
import { createRng, randomSeed } from '../engine/rng';
import { careerAverage, careerEra, formatRate } from '../engine/stats';
import {
  assign, battingRating, canAdd, fillTeam, isComplete, isPitcherSlot, pitchingRating, PRESETS, remove, rosterIds, slotRating, suggestOrder, teamProblems, teamRating,
} from '../engine/teams';
import { FIELD_SLOTS, RELIEF_SLOTS, STARTER_SLOTS, type Player, type Slot, type Team } from '../engine/types';
import { useGame, type Mode } from '../store/game';
import { Badge, parkName, ParkPhoto, Portrait } from './art';
import { Ballpark } from './Ballpark';
import { PlayerPicker } from './PlayerPicker';
import { goStep, TEAM_STEPS, useChair, useStep, type Chair, type Step } from './route';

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
const STEP_NAMES: Record<Step, string> = { lineup: 'Era and lineup', order: 'Batting order', rotation: 'Rotation', bullpen: 'Bullpen', ballpark: 'Field' };
const STEP_SLOTS: Record<Step, readonly Slot[]> = { lineup: FIELD_SLOTS, order: [], rotation: STARTER_SLOTS, bullpen: RELIEF_SLOTS, ballpark: [] };
export const batLine = (p: Player) => `${formatRate(careerAverage(p.batting!))} AVG, ${p.batting!.hr} HR`;
export const armLine = (p: Player) => `${careerEra(p.pitching!).toFixed(2)} ERA, ${p.pitching!.w}-${p.pitching!.l}${p.pitching!.sv >= 50 ? `, ${p.pitching!.sv} SV` : ''}`;
const NOBODY: Team = { name: '', roster: {}, order: [], stadium: '' };

const missing = (team: Team, step: Step) => STEP_SLOTS[step].filter((s) => team.roster[s] === undefined).length;

export function Setup() {
  const { mode, teams, host, locked, setTeam, setHost, lockIn, playGame, startSeries, startSeason } = useGame();
  const asked = useStep();
  const chair = useChair();
  const solo = mode === 'season';
  const start = { game: playGame, series: startSeries, season: startSeason }[mode];
  const used: Chair[] = solo ? [0] : [0, 1];
  const done = (i: Chair) => locked[i] && isComplete(teams[i]);
  // One thing at a time: yours, then the opponent's, then the field. An address that skips ahead lands on what's left to do.
  const first = used.find((i) => !done(i));
  const wanted: Chair | 'field' = asked === 'ballpark' ? 'field' : solo ? 0 : chair;
  const skips = first !== undefined && (wanted === 'field' || wanted > first);
  const field = wanted === 'field' && !skips;
  const side: Chair = skips ? first : wanted === 'field' ? 0 : wanted;
  const step: Step = skips ? 'lineup' : asked;
  const whose = (i: Chair) => (solo ? 'Your club' : i === 0 ? 'Your team' : 'The opponent');

  // Every screen in order: four for each team, then the field.
  const path: [Step, Chair][] = [...used.flatMap((i) => TEAM_STEPS.map((s): [Step, Chair] => [s, i])), ['ballpark', 0]];
  const at = path.findIndex(([s, i]) => s === step && (field || i === side));
  const back = path[at - 1];
  const next = path[at + 1];
  // The last screen of a team locks it in, so it has to be finished.
  const locking = step === 'bullpen';
  const stuck = locking && !isComplete(teams[side]);
  const status = stuck
    ? `${whose(side)} still needs ${teamProblems(teams[side]).join(' and ')}.`
    : field ? (solo ? 'Nine rivals, 90 games, then a championship.' : mode === 'series' ? `${teams[host].name} host games 1, 2, 6 and 7.` : `${teams[host === 0 ? 1 : 0].name} at ${teams[host].name}, ${teams[host].stadium}.`) : '';

  return (
    <div className="pb-10">
      <h1 className="mb-3 text-xl text-dim">{COPY[mode].title}</h1>

      <nav aria-label="Setup">
        <ol className={`grid gap-1.5 sm:gap-2 ${solo ? 'grid-cols-2' : 'grid-cols-[1fr_1fr_auto]'}`}>
          {used.map((i) => {
            const here = !field && side === i;
            const shut = done(i);
            return (
              <li key={i} className="min-w-0">
                <button aria-current={here ? 'step' : undefined} disabled={i === 1 && !done(0)} onClick={() => goStep('lineup', i)} aria-label={`${whose(i)}, ${teams[i].name}${shut ? ', locked in. Change' : ''}`} className={`flex min-h-14 w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left disabled:opacity-45 sm:px-3 ${here ? 'bg-chalk text-navy' : 'glass'}`}>
                  <span className={`grid size-8 shrink-0 place-items-center rounded-lg max-[359px]:hidden ${here ? 'bg-navy' : ''}`}><Badge name={teams[i].name} size={28} /></span>
                  <span className="min-w-0 flex-1 leading-tight"><span className={`flex items-center gap-1 text-xs whitespace-nowrap sm:text-sm ${here ? '' : 'text-dim'}`}>{solo ? 'Your club' : i === 0 ? 'Your team' : 'Opponent'}{shut && <Lock className={`size-3 ${here ? '' : 'text-gold'}`} aria-hidden />}</span><span className="block truncate font-semibold">{teams[i].name || 'Unnamed'}</span></span>
                </button>
              </li>
            );
          })}
          <li>
            <button aria-current={field ? 'step' : undefined} disabled={first !== undefined} onClick={() => goStep('ballpark')} className={`min-h-14 w-full rounded-xl px-4 font-semibold disabled:opacity-45 ${field ? 'bg-chalk text-navy' : 'glass'}`}>Field</button>
          </li>
        </ol>
      </nav>

      {!field && (
        <nav aria-label={`Steps for ${whose(side).toLowerCase()}`} className="mt-4">
          <ol className="grid grid-cols-4 gap-1.5 sm:gap-2">
            {TEAM_STEPS.map((s, i) => {
              const gaps = missing(teams[side], s);
              const now = TEAM_STEPS.indexOf(step);
              return (
                <li key={s}>
                  <button aria-current={s === step ? 'step' : undefined} onClick={() => goStep(s, side)} className="group block w-full rounded-md pt-1 pb-1 text-left" aria-label={`${STEP_NAMES[s]}${gaps ? `, ${gaps} to choose` : ''}`}>
                    <span className={`block h-1.5 rounded-full transition-colors ${s === step ? 'bg-stitch' : i < now ? 'bg-chalk/60' : 'bg-chalk/15 group-hover:bg-chalk/30'}`} />
                    <span className={`mt-2 block text-xs leading-tight font-semibold sm:text-base ${s === step ? '' : 'text-dim'}`}>{STEP_NAMES[s]}{gaps > 0 && <span className="text-gold"> {gaps} open</span>}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      <h2 className="mt-6 mb-4 text-3xl sm:text-5xl">{field ? (mode === 'series' ? 'Pick the fields' : 'Pick the field') : `${side === 0 ? 'Your' : 'Opponent’s'} ${step === 'lineup' ? 'lineup' : STEP_NAMES[step].toLowerCase()}`}</h2>

      {field ? (
        <>
          {!solo && (
            <div className="mb-5">
              <p className="mb-1.5 font-semibold">{mode === 'series' ? 'Who hosts games 1, 2, 6 and 7?' : 'Who’s the home team? They bat last.'}</p>
              <div role="group" aria-label="Home team" className="chips w-fit max-w-full">{used.map((i) => <button key={i} className="chip" aria-pressed={host === i} onClick={() => setHost(i)}>{teams[i].name || whose(i)}</button>)}</div>
            </div>
          )}
          {mode === 'series'
            ? <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2 lg:gap-5">{used.map((i) => <section key={i} aria-label={`${teams[i].name} home field`} className="glass rounded-2xl p-3 sm:p-4"><ParkGallery title={`Home of the ${teams[i].name}`} team={teams[i]} compact onChange={(stadium) => setTeam(i, { ...teams[i], stadium })} /></section>)}</div>
            : <ParkGallery title={solo ? `Home of the ${teams[0].name}` : 'You’re playing at'} team={teams[solo ? 0 : host]} onChange={(stadium) => { const i = solo ? 0 : host; setTeam(i, { ...teams[i], stadium }); }} />}
        </>
      ) : (
        <div className="max-w-3xl">
          <TeamPanel key={side} single={mode === 'game'} step={step} team={teams[side]} role={solo ? 'Your club' : side === 0 ? 'Your team' : 'Opponent'} rival={side === 1 ? teams[0] : NOBODY} onChange={(t) => setTeam(side, t)} />
        </div>
      )}

      <div className="dock fixed inset-x-0 bottom-0 z-10 px-4 pt-7 pb-(--dock-gap) sm:px-6">
        <div className="mx-auto max-w-[69rem] items-center gap-6 sm:flex">
          <p className={`flex-1 text-sm max-sm:mb-2 leading-tight text-dim sm:text-base ${status ? '' : 'sr-only'}`} role="status">{status}</p>
          <div className="flex items-center gap-3 sm:ml-auto">
            {back && <button className="btn btn-line shrink-0" onClick={() => goStep(...back)}>Back</button>}
            {next
              ? <button className="btn btn-main min-w-36 text-lg max-sm:flex-1" disabled={stuck} onClick={() => { if (locking) lockIn(side); goStep(...next); }}>{locking ? <><Lock className="size-5" aria-hidden />{solo ? 'Lock in your club' : side === 0 ? 'Lock in your team' : 'Lock in opponent'}</> : `Next: ${STEP_NAMES[next[0]].toLowerCase()}`}</button>
              : <button className="btn btn-main min-w-36 text-lg max-sm:flex-1" onClick={start}>{COPY[mode].action}</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** `rival` is a team that has already picked, so its players are off the table. */
function TeamPanel({ single, step, team, role, rival, onChange }: { single: boolean; step: Step; team: Team; role: string; rival: Team; onChange: (team: Team) => void }) {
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
          <p className="mb-2 text-dim" role="status">{quick ? 'Ready. You can still change anyone below.' : 'Pick an era, or choose your own players.'}</p>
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
                  <><span className="grid size-9 place-items-center rounded-full border-2 border-dashed border-chalk/40"><Plus className="size-5" aria-hidden /></span><span className="text-dim">Choose {/^[aeiou]/i.test(SLOT_NAMES[slot]) ? 'an' : 'a'} {SLOT_NAMES[slot].toLowerCase().replace(/ \d$/, '').replace('relief', 'reliever').replace('setup', 'setup man')}</span></>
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
function ParkGallery({ title, team, compact = false, onChange }: { title: string; team: Team; compact?: boolean; onChange: (name: string) => void }) {
  const chosen = getStadium(team.stadium);
  const [group, setGroup] = useState(() => PARK_GROUPS.find((g) => g.parks.includes(chosen))!);
  return (
    <div className={compact ? '' : 'grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]'}>
      <div className={compact ? 'mb-4' : 'glass rounded-2xl p-4 lg:sticky lg:top-4'} aria-live="polite">
        <p className="text-dim">{title}</p>
        <p className="num text-3xl leading-tight">{parkName(chosen.name)}</p>
        <ParkPhoto stadium={chosen} />
        {chosen.note && <p className="mt-3">{chosen.note}</p>}
        <Ballpark stadium={chosen} labels className="mt-3 w-full rounded-xl bg-linear-to-b from-[#0a1226] to-[#14285a]" />
        <div className="mt-3"><ParkFacts name={chosen.name} /></div>
      </div>
      <div>
        <div role="group" aria-label="Show parks from" className="chips mb-3 grid! max-w-full grid-cols-2 sm:flex! sm:w-fit">{PARK_GROUPS.map((g) => <button key={g.label} className="chip" aria-pressed={g === group} onClick={() => setGroup(g)}>{g.label}</button>)}</div>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Choose a park">
          {group.parks.map((s) => (
            <li key={s.name}>
              <button aria-label={s.name} aria-pressed={s.name === chosen.name} onClick={() => onChange(s.name)} className="flex h-full w-full flex-col justify-between gap-2 rounded-xl bg-linear-to-b from-[#0a1226] to-[#14285a] p-3 text-left ring-1 ring-rail transition-shadow hover:ring-2 hover:ring-chalk/50 aria-pressed:ring-3 aria-pressed:ring-stitch">
                <Ballpark stadium={s} className="w-full" />
                <span className="leading-tight font-semibold">{parkName(s.name)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
