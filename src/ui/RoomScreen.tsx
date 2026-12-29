import { Check, Copy, Share2, Wifi, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { getPlayer } from '../engine/data/players';
import { stadiums } from '../engine/data/stadiums';
import { identities } from '../engine/data/teams';
import { DRAFT_SLOTS, GRACE, moves, openSlots, otherSeat, pickName, replay, roomSeries, seatOf, tapeAt, type Chair, type Room, type RoomKind, type RoomState, type Seat } from '../engine/room';
import { seriesMvp, seriesWinner, seriesWins, type Series } from '../engine/series';
import { lineSummary } from '../engine/stats';
import { battingRating, canAdd, isPitcherSlot, pitchingRating, rosterIds, slotRating, teamRating } from '../engine/teams';
import { PITCHER_SLOTS, type Player, type Slot, type Team } from '../engine/types';
import { hasRooms } from '../net/line';
import { countGame, headToHead, reportGame, type Rival } from '../net/records';
import { cleanCode, createRoom, openRoom, roomLink, savedRoom, saveRoom, type RoomLine, type Trouble, type View } from '../net/rooms';
import { Badge, Portrait } from './art';
import { Plate, Tabs } from './bits';
import { holdFor, MvpCard, Playback } from './LiveGame';
import { PlayerPicker } from './PlayerPicker';
import { go, goRoom, useRoomCode } from './route';
import { armLine, batLine, SLOT_NAMES } from './Setup';

export function RoomScreen() {
  const code = cleanCode(useRoomCode());
  if (!hasRooms) return <Notice title="Rooms aren’t open yet" text="This copy of the game can’t connect to a friend."><button className="btn btn-main" onClick={() => go('home')}>Back to the start</button></Notice>;
  return code.length === 5 ? <InRoom key={code} code={code} /> : <Doorway />;
}

function Notice({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return <div className="mx-auto max-w-xl py-12"><h1 className="text-4xl" role="status">{title}</h1><p className="mt-3 text-lg text-dim">{text}</p><div className="mt-6 flex flex-wrap gap-2">{children}</div></div>;
}

// --- Making and joining -------------------------------------------------------------------------

const NAME = 'baseball-legends-name';
const oldName = () => { try { return localStorage.getItem(NAME) ?? ''; } catch { return ''; } };

function ChairForm({ rival, parkLabel, action, onDone, children }: { rival?: Chair; parkLabel: string; action: string; onDone: (chair: Omit<Chair, 'uid'>) => Promise<string | null>; children?: ReactNode }) {
  const [name, setName] = useState(oldName);
  const [team, setTeam] = useState(() => identities.find((t) => t.name !== rival?.team)!.name);
  const [park, setPark] = useState(rival ? 'Dodger Stadium' : 'Fenway Park');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) { setProblem('Add your name so your friend knows it’s you.'); return; }
    try { localStorage.setItem(NAME, clean); } catch { /* not saved */ }
    setBusy(true);
    setProblem(null);
    const trouble = await onDone({ name: clean, team, park }).catch(() => 'Couldn’t connect. Check your internet and try again.');
    setProblem(trouble);
    setBusy(false);
  };
  return (
    <form onSubmit={submit} className="glass space-y-5 rounded-2xl p-4 sm:p-5">
      <label className="block"><span className="mb-1 block font-semibold">Your name</span><input className="field" value={name} maxLength={18} autoComplete="nickname" onChange={(e) => setName(e.target.value)} /><span className="mt-1 block text-sm text-dim">Everyone can see it on the leaderboard, so a nickname is fine.</span></label>
      <div>
        <p className="mb-2 font-semibold" id="room-team">Your team: {team}</p>
        <div className="grid grid-cols-5 gap-1.5" role="group" aria-labelledby="room-team">
          {identities.map((t) => (
            <button key={t.name} type="button" aria-label={t.name} title={t.name} aria-pressed={t.name === team} disabled={t.name === rival?.team} onClick={() => setTeam(t.name)} className="grid place-items-center rounded-xl bg-plate/80 py-2 ring-inset transition-colors hover:bg-[#1b2b52] aria-pressed:bg-stitch/25 aria-pressed:ring-2 aria-pressed:ring-stitch disabled:opacity-25"><Badge name={t.name} size={40} /></button>
          ))}
        </div>
      </div>
      <label className="block"><span className="mb-1 block font-semibold">{parkLabel}</span><select className="field" value={park} onChange={(e) => setPark(e.target.value)}>{stadiums.map((s) => <option key={s.name}>{s.name}</option>)}</select></label>
      {children}
      {problem && <p role="alert" className="font-semibold text-gold">{problem}</p>}
      <button className="btn btn-main w-full text-lg" disabled={busy}>{busy ? 'One moment' : action}</button>
    </form>
  );
}

function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void }) {
  return (
    <div>
      <p className="mb-1 font-semibold">{label}</p>
      <div role="group" aria-label={label} className="chips w-fit">{options.map(([id, text]) => <button key={id} type="button" className="chip" aria-pressed={id === value} onClick={() => onChange(id)}>{text}</button>)}</div>
    </div>
  );
}

function Doorway() {
  const [kind, setKind] = useState<RoomKind>('single');
  const [clock, setClock] = useState(30);
  const [code, setCode] = useState('');
  const back = savedRoom();
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div><h1 className="text-4xl sm:text-5xl">Play a friend</h1><p className="mt-2 max-w-[56ch] text-lg text-dim">Draft against each other, one player at a time. Then watch the same game together on both phones.</p><button className="btn btn-line mt-4" onClick={() => go('records')}>Leaderboard and your record</button></div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
        <section aria-labelledby="new-room" className="lg:order-1">
          <h2 id="new-room" className="mb-2 text-2xl">Start a room</h2>
          <ChairForm parkLabel="Your ballpark" action="Get a code" onDone={async (chair) => { const made = await createRoom(kind, clock, chair); saveRoom(made); goRoom(made); return null; }}>
            <Choice label="What to play" value={kind} onChange={setKind} options={[['single', 'One game'], ['series', 'Best of seven']]} />
            <Choice label="Time for each pick" value={clock} onChange={setClock} options={[[30, '30 seconds'], [60, '1 minute']]} />
            <p className="text-sm text-dim">You each draft nine hitters, {kind === 'single' ? 'a starter' : 'four starters'} and a closer. The other pitchers are handed out evenly.</p>
          </ChairForm>
        </section>
        <section aria-labelledby="have-code" className="order-first lg:order-2">
          <h2 id="have-code" className="mb-2 text-2xl">Join with a code</h2>
          <form className="glass flex gap-2 rounded-2xl p-4" onSubmit={(e) => { e.preventDefault(); if (code.length === 5) goRoom(code); }}>
            <input aria-label="Room code" className="field num min-w-0 flex-1 text-center text-2xl tracking-[0.2em] uppercase" value={code} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder="•••••" onChange={(e) => setCode(cleanCode(e.target.value))} />
            <button className="btn btn-main" disabled={code.length < 5}>Join</button>
          </form>
          {back && <button className="btn btn-line mt-3 w-full" onClick={() => goRoom(back)}>Go back to room {back}</button>}
        </section>
      </div>
    </div>
  );
}

// --- Inside a room ------------------------------------------------------------------------------

const TROUBLE: Record<Trouble, [string, string]> = {
  gone: ['This room is closed', 'The code may be wrong, or the person who made the room has left.'],
  full: ['This room is full', 'Two people are already playing here. You can start a room of your own.'],
  version: ['One of you has an older version', 'Close the game on both phones and open it again. Then start a new room.'],
  offline: ['Couldn’t connect', 'Check your internet connection, then try again.'],
};

function InRoom({ code }: { code: string }) {
  const [view, setView] = useState<View | null>(null);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [up, setUp] = useState(true);
  const [line, setLine] = useState<RoomLine | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let open: RoomLine | null = null;
    let left = false;
    openRoom(code, (v) => { if (!left) setView(v); }, (why) => { if (!left) { if (why !== 'offline' && savedRoom() === code) saveRoom(''); setTrouble(why); } }, (on) => { if (!left) setUp(on); })
      .then((l) => { if (left) l.close(); else { open = l; setLine(l); } })
      .catch(() => { if (!left) setTrouble('offline'); });
    return () => { left = true; open?.close(); };
  }, [code, tries]);
  const mine = view?.mine ?? null;
  useEffect(() => { if (mine) saveRoom(code); }, [mine, code]);

  if (trouble) return <Notice title={TROUBLE[trouble][0]} text={TROUBLE[trouble][1]}>{trouble === 'offline' && <button className="btn btn-main" onClick={() => { setTrouble(null); setTries(tries + 1); }}>Try again</button>}<button className={`btn ${trouble === 'offline' ? 'btn-line' : 'btn-main'}`} onClick={() => goRoom('')}>Start a room</button></Notice>;
  if (!view || !line) return <p role="status" className="py-16 text-center text-xl text-dim">Opening room {code}</p>;
  if (!mine) {
    const { host } = view.room.seats;
    return (
      <div className="mx-auto max-w-xl space-y-5">
        <div className="flex items-center gap-4"><Badge name={host.team} size={64} /><div><h1 className="text-4xl">{host.name} wants a game</h1><p className="mt-1 text-lg text-dim">{view.room.kind === 'series' ? 'Best of seven' : `One game at ${host.park}`}, with {view.room.clock === 60 ? 'a minute' : '30 seconds'} for each pick.</p></div></div>
        <ChairForm rival={host} parkLabel={view.room.kind === 'series' ? 'Your ballpark' : 'Your ballpark, for a rematch'} action="Take a seat" onDone={async (chair) => (await line.sit(chair)) ? null : 'Someone else just took this seat.'} />
      </div>
    );
  }
  return <Seated code={code} view={view} mine={mine} line={line} up={up} />;
}

function Seated({ code, view, mine, line, up }: { code: string; view: View; mine: Seat; line: RoomLine; up: boolean }) {
  const { room } = view;
  const state = useMemo(() => replay(room), [room]);
  const rival = room.seats[otherSeat(mine)];
  const act = useCallback((choose: (s: RoomState) => string | null) => { void line.act((r: Room) => choose(replay(r))).catch(() => { /* the bar at the top says the connection is down */ }); }, [line]);
  const leave = async () => {
    if (!confirm(mine === 'host' ? 'Leave and close this room for both of you?' : 'Leave this room?')) return;
    saveRoom('');
    await line.leave().catch(() => { /* already gone */ });
    goRoom('');
  };
  if (!rival && room.log.length > 0) return <Notice title="Your friend left" text="That ends this room. Start another whenever you’re both ready."><button className="btn btn-main" onClick={async () => { saveRoom(''); await line.leave().catch(() => { /* already gone */ }); goRoom(''); }}>Start a new room</button></Notice>;
  return (
    <div className="space-y-6">
      <People view={view} mine={mine} up={up} line={line} onLeave={leave} />
      {!rival ? <Waiting code={code} />
        : state.phase === 'lobby' ? <Lobby rival={rival} onStart={() => act((s) => (s.phase === 'lobby' ? moves.start() : null))} />
        : state.phase === 'draft' ? <Draft key={state.match} room={room} state={state} mine={mine} rival={rival} now={line.now} act={act} />
        : <Together code={code} room={room} state={state} mine={mine} rival={rival} now={line.now} act={act} />}
    </div>
  );
}

const SHOUTS = ['👏', '🔥', '😮', '😂', '😤'] as const;
const SHOUT_NAMES = ['Nice one', 'On fire', 'Wow', 'Ha', 'Come on'] as const;

function People({ view, mine, up, line, onLeave }: { view: View; mine: Seat; up: boolean; line: RoomLine; onLeave: () => void }) {
  const { seats } = view.room;
  const person = (seat: Seat) => {
    const chair = seats[seat];
    if (!chair) return null;
    const here = seat === mine ? up : view.here[seat];
    return (
      <div className={`relative flex min-w-0 items-center gap-2.5 ${seat === mine ? '' : 'flex-row-reverse text-right'}`}>
        <Badge name={chair.team} size={38} />
        <p className="min-w-0 leading-tight"><span className="block truncate font-semibold">{seat === mine ? 'You' : chair.name}</span><span className={`flex items-center gap-1 text-sm ${here ? 'text-dim' : 'text-gold'} ${seat === mine ? '' : 'justify-end'}`}>{here ? <Wifi className="size-3.5" aria-hidden /> : <WifiOff className="size-3.5" aria-hidden />}{here ? 'Here' : seat === mine ? 'Reconnecting' : 'Away'}</span></p>
        <Bubble shout={view.say[seat]} now={line.now} who={seat === mine ? 'You' : chair.name} />
      </div>
    );
  };
  return (
    <section aria-label="Room" className="glass rounded-2xl p-3">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        {person(mine)}
        <span className="text-dim">{seats.guest ? 'vs.' : ''}</span>
        {person(otherSeat(mine))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        {seats.guest ? <div role="group" aria-label="Reactions" className="flex">{SHOUTS.map((s, i) => <button key={s} className="grid h-11 w-10 place-items-center rounded-lg text-xl hover:bg-chalk/10 sm:w-11" aria-label={SHOUT_NAMES[i]} onClick={() => line.shout(i)}>{s}</button>)}</div> : <span />}
        <button className="min-h-11 px-1 text-sm whitespace-nowrap text-dim underline underline-offset-4" onClick={onLeave}>Leave room</button>
      </div>
    </section>
  );
}

function Bubble({ shout, now, who }: { shout: View['say'][Seat]; now: () => number; who: string }) {
  const [gone, setGone] = useState(0);
  const at = shout?.at ?? 0;
  useEffect(() => {
    if (!at) return;
    const timer = setTimeout(() => setGone(at), Math.max(0, at + 3500 - now()));
    return () => clearTimeout(timer);
  }, [at, now]);
  if (!shout || gone >= at) return null;
  return <span key={at} role="status" aria-label={`${who}: ${SHOUT_NAMES[shout.what]}`} className="plate-flip absolute -top-3 z-10 grid size-14 place-items-center rounded-full bg-chalk text-3xl shadow-xl">{SHOUTS[shout.what]}</span>;
}

function Waiting({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const link = roomLink(code);
  const share = async () => {
    const data = { title: 'Baseball Legends', text: `Draft against me in Baseball Legends. The code is ${code}.`, url: link };
    if (navigator.share) { await navigator.share(data).catch(() => { /* closed the share sheet */ }); return; }
    await copy();
  };
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { prompt('Copy this link', link); } };
  return (
    <section className="py-4 text-center">
      <h1 className="text-xl text-dim">Send your friend this code</h1>
      <p className="num my-5 flex justify-center gap-1.5 text-[clamp(3.2rem,15vw,6.5rem)] leading-none" aria-label={[...code].join(' ')}>{[...code].map((c, i) => <Plate key={i} value={c} className="px-[0.12em]" />)}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button className="btn btn-main text-lg" onClick={share}><Share2 className="size-5" aria-hidden />Send the link</button>
        <button className="btn btn-line" onClick={copy}>{copied ? <Check className="size-5" aria-hidden /> : <Copy className="size-5" aria-hidden />}{copied ? 'Copied' : 'Copy link'}</button>
      </div>
      <p className="mt-6 text-dim" role="status">The room stays open. You can leave this screen and come back.</p>
    </section>
  );
}

function Lobby({ rival, onStart }: { rival: Chair; onStart: () => void }) {
  return (
    <section className="py-4 text-center">
      <h1 className="text-4xl" role="status">{rival.name} is in</h1>
      <p className="mx-auto mt-3 max-w-[46ch] text-lg text-dim">A coin flip decides who picks first. After that you take turns, and whoever picks second gets two in a row.</p>
      <button className="btn btn-main mt-6 px-8 text-lg" onClick={onStart}>Start the draft</button>
    </section>
  );
}

// --- The draft ----------------------------------------------------------------------------------

type Act = (choose: (s: RoomState) => string | null) => void;
const slotLabel = (slot: Slot) => (slot === 'CP1' ? 'CL' : slot);

function useClock(now: () => number, every: number): number {
  const [time, setTime] = useState(now);
  useEffect(() => { const timer = setInterval(() => setTime(now()), every); return () => clearInterval(timer); }, [now, every]);
  return time;
}

function Draft({ room, state, mine, rival, now, act }: { room: Room; state: RoomState; mine: Seat; rival: Chair; now: () => number; act: Act }) {
  const [slot, setSlot] = useState<Slot | null>(null);
  const [tab, setTab] = useState<'mine' | 'theirs'>('mine');
  const [ready, setReady] = useState<{ id: number; slot: Slot } | null>(null);
  const { kind, picks, turn, deadline, teams } = state;
  const myTurn = turn === mine;
  const team = teams[mine];
  const theirs = teams[otherSeat(mine)];
  const taken = useMemo(() => rosterIds(theirs), [theirs]);
  const last = picks.at(-1);
  const lastText = last ? `${last.seat === mine ? 'You' : rival.name} took ${pickName(last)}, ${SLOT_NAMES[last.slot].toLowerCase()}` : '';

  const usable = !!ready && !taken.has(ready.id) && team.roster[ready.slot] === undefined && canAdd(team, getPlayer(ready.id), ready.slot);
  // A player lined up ahead of time goes in the moment it's your turn.
  useEffect(() => {
    if (!myTurn || !ready) return;
    if (usable) act((s) => (s.turn === mine && s.picks.length === picks.length ? moves.pick(ready.id, ready.slot) : null));
    setReady(null);
  }, [myTurn, ready, usable, act, mine, picks.length]);

  // When time runs out, the best player left is taken. If this phone has gone quiet, the other one does it.
  useEffect(() => {
    const wait = deadline - now() + (myTurn ? 0 : GRACE + 400);
    const timer = setTimeout(() => act((s) => (s.phase === 'draft' && s.picks.length === picks.length ? moves.auto(picks.length) : null)), Math.max(0, wait));
    return () => clearTimeout(timer);
  }, [deadline, myTurn, picks.length, now, act]);

  const arm = slot !== null && isPitcherSlot(slot);
  const allowed = useCallback((p: Player) => slot !== null && !taken.has(p.id) && canAdd(team, p, slot), [slot, taken, team]);
  const rate = useCallback((p: Player) => (arm ? pitchingRating(p.id) : battingRating(p.id)), [arm]);
  const choose = (p: Player) => { setReady({ id: p.id, slot: slot! }); setSlot(null); };

  return (
    <div className="space-y-4">
      <TurnBar key={picks.length} myTurn={myTurn} rival={rival.name} first={picks.length === 0} pick={picks.length + 1} total={DRAFT_SLOTS[kind].length * 2} deadline={deadline} clock={room.clock} now={now} />
      <p role="status" className="sr-only">{myTurn ? 'Your pick' : `${rival.name} is picking`}</p>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p aria-live="polite" className="min-w-0 leading-snug text-dim">{ready && !myTurn ? `Next for you: ${getPlayer(ready.id).name}${usable ? '' : ', but he’s been taken. Choose someone else.'}` : lastText || 'Tap a position to choose a player.'}</p>
        {myTurn && <button className="btn btn-line min-h-10 shrink-0 px-3.5" onClick={() => act((s) => (s.turn === mine && s.picks.length === picks.length ? moves.auto(picks.length) : null))}>Pick for me</button>}
      </div>
      <div className="lg:hidden"><Tabs label="Teams" value={tab} onChange={setTab} tabs={[{ id: 'mine', label: `Your team (${countPicks(state, mine)})` }, { id: 'theirs', label: `${rival.name} (${countPicks(state, otherSeat(mine))})` }]} /></div>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className={tab === 'mine' ? '' : 'hidden lg:block'}><Sheet title="Your team" team={team} slots={DRAFT_SLOTS[kind]} fresh={last?.seat === mine ? last.slot : null} onOpen={setSlot} /></div>
        <div className={tab === 'theirs' ? '' : 'hidden lg:block'}><Sheet title={`${rival.name}’s team`} team={theirs} slots={DRAFT_SLOTS[kind]} fresh={last?.seat === mine ? null : last?.slot ?? null} /></div>
      </div>
      {slot && openSlots(kind, team).includes(slot) && <PlayerPicker title={myTurn ? `Draft: ${SLOT_NAMES[slot].toLowerCase()}` : `Up next: ${SLOT_NAMES[slot].toLowerCase()}`} side={arm ? 'arm' : 'bat'} rating={rate} allowed={allowed} onPick={choose} onClose={() => setSlot(null)} />}
    </div>
  );
}

const countPicks = (state: RoomState, seat: Seat) => state.picks.filter((p) => p.seat === seat).length;

function TurnBar({ myTurn, rival, first, pick, total, deadline, clock, now }: { myTurn: boolean; rival: string; first: boolean; pick: number; total: number; deadline: number; clock: number; now: () => number }) {
  const time = useClock(now, 200);
  const left = Math.max(0, deadline - time);
  const seconds = Math.min(clock, Math.ceil(left / 1000));
  const waiting = left > clock * 1000;
  return (
    <section aria-label="Draft" className={`sticky top-2 z-10 overflow-hidden rounded-2xl p-4 shadow-xl ring-1 ${myTurn ? 'bg-[#3a1420] ring-stitch' : 'bg-panel ring-rail'}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0"><h1 className="text-2xl break-words sm:text-3xl">{myTurn ? 'Your pick' : `${rival} is picking`}</h1><p className="text-dim">{waiting && first ? `${myTurn ? 'You won' : `${rival} won`} the coin flip` : `Pick ${pick} of ${total}`}</p></div>
        <p className={`num w-16 text-right text-5xl leading-none ${seconds <= 5 ? 'text-gold' : ''}`} role="timer" aria-label={`${seconds} seconds left`}>{seconds}</p>
      </div>
      <span aria-hidden className="absolute inset-x-0 bottom-0 block h-1.5 origin-left bg-gold" style={{ transform: `scaleX(${Math.min(1, left / (clock * 1000))})` }} />
    </section>
  );
}

function Sheet({ title, team, slots, fresh = null, onOpen }: { title: string; team: Team; slots: readonly Slot[]; fresh?: Slot | null; onOpen?: (slot: Slot) => void }) {
  const rating = teamRating(team);
  return (
    <section aria-label={title} className="glass rounded-2xl p-3 sm:p-4">
      <div className="mb-3 flex items-center gap-3">
        <Badge name={team.name} size={44} /><div className="min-w-0 flex-1"><h2 className="truncate text-2xl">{title}</h2><p className="text-dim">{team.name}</p></div>
        <dl className="flex gap-3 text-center">{([['Bats', rating.bats], ['Arms', rating.arms]] as const).map(([label, value]) => <div key={label}><dd className="num text-2xl leading-none">{value || '-'}</dd><dt className="text-sm text-dim">{label}</dt></div>)}</dl>
      </div>
      <ul className="divide-y divide-rail overflow-hidden rounded-xl bg-plate/70">
        {slots.map((slot) => {
          const id = team.roster[slot];
          const label = <span className="num w-11 shrink-0 text-lg text-dim">{slotLabel(slot)}</span>;
          if (id === undefined) {
            return <li key={slot}>{onOpen
              ? <button className="flex min-h-13 w-full items-center gap-3 px-2 py-1.5 text-left hover:bg-chalk/5" onClick={() => onOpen(slot)} aria-label={`${SLOT_NAMES[slot]}: open. Choose a player`}>{label}<span className="flex-1 font-semibold underline decoration-chalk/30 underline-offset-4">{SLOT_NAMES[slot]}</span></button>
              : <p className="flex min-h-13 items-center gap-3 px-2 text-dim">{label}{SLOT_NAMES[slot]}</p>}</li>;
          }
          const player = getPlayer(id);
          return (
            <li key={slot} className={`flex min-h-13 items-center gap-3 px-2 py-1.5 ${slot === fresh ? 'arrive bg-gold/15' : ''}`}>
              {label}<Portrait player={player} size={36} />
              <span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-lg font-semibold">{player.name}</span><span className="block truncate text-sm text-dim">{isPitcherSlot(slot) ? armLine(player) : batLine(player)}</span></span>
              <span className="num text-xl">{slotRating(player, slot)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// --- The game -----------------------------------------------------------------------------------

function Together({ code, room, state, mine, rival, now, act }: { code: string; room: Room; state: RoomState; mine: Seat; rival: Chair; now: () => number; act: Act }) {
  const series = useMemo(() => roomSeries(state), [state]);
  const next = state.games.length + 1;
  const ready = (
    <ReadyButton waiting={state.ready[mine]} rivalReady={state.ready[otherSeat(mine)]} rival={rival.name} label={next === 1 ? 'Play ball' : `Ready for game ${next}`} onReady={() => act((s) => (s.phase === 'play' && s.games.length + 1 === next && !s.ready[mine] ? moves.ready(next) : null))} />
  );
  if (state.games.length === 0) {
    const drafted = DRAFT_SLOTS[state.kind];
    const all = [...drafted.filter((s) => !isPitcherSlot(s)), ...PITCHER_SLOTS];
    return (
      <div className="space-y-5">
        <div><h1 className="text-4xl">{state.match > 0 && state.picks.length ? 'Ready when you both are' : 'The rosters are set'}</h1><p className="mt-2 text-lg text-dim">{series.teams[1].name} at {series.teams[0].name}, {series.teams[0].stadium}. The rest of each pitching staff was handed out evenly.</p></div>
        {ready}
        <div className="grid items-start gap-5 lg:grid-cols-2"><Sheet title="Your team" team={state.teams[mine]} slots={all} /><Sheet title={`${rival.name}’s team`} team={state.teams[otherSeat(mine)]} slots={all} /></div>
      </div>
    );
  }
  return <SharedGame key={`${state.match}:${state.games.length}`} code={code} room={room} state={state} series={series} mine={mine} rival={rival} now={now} act={act} ready={ready} />;
}

function ReadyButton({ waiting, rivalReady, rival, label, onReady }: { waiting: boolean; rivalReady: boolean; rival: string; label: string; onReady: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button className="btn btn-main px-7 text-lg" disabled={waiting} onClick={onReady}>{waiting ? 'You’re ready' : label}</button>
      <p role="status" className="text-dim">{waiting ? `Waiting for ${rival}.` : rivalReady ? `${rival} is ready.` : 'It starts when you’re both ready.'}</p>
    </div>
  );
}

function SharedGame({ code, room, state, series, mine, rival, now, act, ready }: { code: string; room: Room; state: RoomState; series: Series; mine: Seat; rival: Chair; now: () => number; act: Act; ready: ReactNode }) {
  const { result } = series.games.at(-1)!;
  const { events } = result;
  const { tape } = state.games.at(-1)!;
  const [time, setTime] = useState(now);
  const { shown } = tapeAt(events, tape, holdFor, time);
  const at = useRef(shown);
  useEffect(() => { at.current = shown; }, [shown]);

  // Both phones work out the same spot from the same clock, so nothing has to be sent for each play.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const t = now();
      setTime(t);
      const { next } = tapeAt(events, tape, holdFor, t);
      if (next !== null) timer = setTimeout(tick, Math.max(20, next + 5));
    };
    tick();
    return () => clearTimeout(timer);
  }, [events, tape, now]);

  const done = shown >= events.length;
  // Both phones already know how this game comes out, so they agree on it now. It's added to the records at the end.
  const [report] = useState(() => ({ code, room, state, mine }));
  const [resultId, setResultId] = useState<string | null>(null);
  useEffect(() => { reportGame(report.code, report.room, report.state, report.mine).then(setResultId, () => { /* it won't count */ }); }, [report]);
  const [versus, setVersus] = useState<Rival | null>(null);
  useEffect(() => {
    if (!done || !resultId) return;
    let gone = false;
    const { [mine]: me, [otherSeat(mine)]: them } = report.room.seats;
    // The other phone may not have reported yet, so this looks again a moment later.
    const count = async (again: boolean) => {
      await countGame(resultId);
      const record = await headToHead(me!, them!);
      if (gone) return;
      setVersus(record);
      if (again) setTimeout(() => { if (!gone) void count(false).catch(() => { /* next time */ }); }, 2500);
    };
    void count(true).catch(() => { /* it gets counted the next time either player opens the leaderboard */ });
    return () => { gone = true; };
  }, [done, resultId, report, mine]);
  const setPlaying = (on: boolean) => act(() => (on ? moves.play : moves.hold)(at.current, tape.speed));
  const setSpeed = (speed: number) => act(() => (tape.playing ? moves.play : moves.hold)(at.current, speed));
  const who = tape.by === mine ? 'You' : rival.name;
  const over = seriesWinner(series) !== null;
  const wins = seriesWins(done ? series : { games: series.games.slice(0, -1) });
  const score = ([0, 1] as const).map((i) => ({ seat: seatOf(state.match, i), wins: wins[i] }));
  const [me, them] = [score.find((s) => s.seat === mine)!, score.find((s) => s.seat !== mine)!];
  const mvp = done && over && state.kind === 'series' ? seriesMvp(series) : null;

  return (
    <div className="space-y-4">
      {state.kind === 'series' && <p className="text-lg" role="status"><span className="font-semibold">{done && over ? (me.wins > them.wins ? 'You win the series' : `${rival.name} wins the series`) : `Game ${series.games.length}`}</span><span className="text-dim">. You {me.wins}, {rival.name} {them.wins}</span></p>}
      <Playback
        live={{ result, title: `${result.away.name} at ${result.home.name}` }}
        deck={{ shown, playing: tape.playing, speed: tape.speed, setPlaying, setSpeed }}
        aside={!done && (!tape.playing || (tape.by === null && time < tape.at)) ? <p role="status" className="font-semibold text-gold">{tape.playing ? 'Here we go.' : `${who} paused the game. Either of you can start it again.`}</p> : null}
        actions={(
          <div className="space-y-4">
            {mvp && <MvpCard title="Series MVP" playerId={mvp.playerId} detail={lineSummary(mvp.line)} />}
            {versus && <p role="status" className="text-lg">{versus.w === versus.l ? `You and ${rival.name} are even at ${versus.w}-${versus.l}.` : versus.w > versus.l ? `You lead ${rival.name} ${versus.w}-${versus.l}.` : `${rival.name} leads you ${versus.l}-${versus.w}.`} <button className="min-h-11 underline underline-offset-4" onClick={() => go('records')}>See the leaderboard</button></p>}
            {over || state.kind === 'single' ? <Again state={state} mine={mine} rival={rival} act={act} /> : ready}
          </div>
        )}
      />
    </div>
  );
}

function Again({ state, mine, rival, act }: { state: RoomState; mine: Seat; rival: Chair; act: Act }) {
  const { match } = state;
  const [me, them] = [state.want[mine], state.want[otherSeat(mine)]];
  const words = { same: 'a rematch', draft: 'a new draft' } as const;
  const ask = (how: 'same' | 'draft') => act((s) => (s.match === match && s.want[mine] !== how ? moves.again(how) : null));
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button className={`btn ${me === 'same' ? 'bg-gold text-navy' : 'btn-main'}`} aria-pressed={me === 'same'} onClick={() => ask('same')}>Rematch, same teams</button>
        <button className={`btn ${me === 'draft' ? 'bg-gold text-navy' : 'btn-line'}`} aria-pressed={me === 'draft'} onClick={() => ask('draft')}>New draft</button>
      </div>
      <p role="status" className="mt-2 text-dim">{them && me !== them ? `${rival.name} wants ${words[them]}.` : me ? `Waiting for ${rival.name}.` : 'You both have to choose the same one.'}</p>
    </div>
  );
}
