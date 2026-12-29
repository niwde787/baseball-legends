import { buildPrint, type Chair, type Entry, type Room, type RoomKind, type Seat } from '../engine/room';
import { firebaseConfig } from './config';

/** `VITE_ROOMS=local` points at a database on this computer, for tests. */
const LOCAL = import.meta.env.VITE_ROOMS === 'local';
const settings = LOCAL ? { apiKey: 'demo', projectId: 'demo-bbl', databaseURL: 'http://127.0.0.1:9000?ns=demo-bbl' } : firebaseConfig;
/** The single-file version can't reach the internet, so it goes without. */
export const hasRooms = !!settings && import.meta.env.MODE !== 'single';

export interface Shout { what: number; at: number }
/** What one phone sees of a room. `mine` is null until this player has a seat. */
export interface View {
  room: Room;
  mine: Seat | null;
  here: Record<Seat, boolean>;
  say: Partial<Record<Seat, Shout>>;
}
export type Trouble = 'gone' | 'full' | 'version' | 'offline';

/** No vowels, and nothing that looks like something else, so codes are easy to read out and never spell a word. */
const LETTERS = 'BCDFGHJKMNPQRTVWXZ2346789';
export const cleanCode = (text: string) => [...text.toUpperCase()].filter((c) => LETTERS.includes(c)).join('').slice(0, 5);
const newCode = () => [...crypto.getRandomValues(new Uint32Array(5))].map((n) => LETTERS[n % LETTERS.length]).join('');
export const roomLink = (code: string) => `${location.origin}${location.pathname}#room/${code}`;

const SAVED = 'baseball-legends-room';
/** The room this phone is in, so the front page can offer a way back. */
export const savedRoom = () => { try { return localStorage.getItem(SAVED) ?? ''; } catch { return ''; } };
export const saveRoom = (code: string) => { try { if (code) localStorage.setItem(SAVED, code); else localStorage.removeItem(SAVED); } catch { /* not saved */ } };

async function connect() {
  const [{ initializeApp }, auth, db] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/database')]);
  const app = initializeApp(settings!);
  const login = auth.getAuth(app);
  const base = db.getDatabase(app);
  if (LOCAL) { auth.connectAuthEmulator(login, 'http://127.0.0.1:9099', { disableWarnings: true }); db.connectDatabaseEmulator(base, '127.0.0.1', 9000); }
  await login.authStateReady();
  // No email and no password. This only lets a phone prove it's the same one when it comes back.
  const { uid } = login.currentUser ?? (await auth.signInAnonymously(login)).user;
  let offset = 0;
  db.onValue(db.ref(base, '.info/serverTimeOffset'), (s) => { offset = s.val() ?? 0; });
  return { ...db, base, uid, now: () => Date.now() + offset };
}
let line: ReturnType<typeof connect> | null = null;
const getLine = () => (line ??= connect().catch((error: unknown) => { line = null; throw error; }));

const key = (n: number) => `n${String(n).padStart(4, '0')}`;
/** With no connection Firebase waits forever, so this gives up for it. */
const inTime = <T>(work: Promise<T>): Promise<T> => Promise.race([work, new Promise<never>((_, no) => { setTimeout(() => no(new Error('No answer')), 12_000); })]);
const denied = (error: unknown) => /permission.denied/i.test(String(error));

export async function createRoom(kind: RoomKind, clock: number, chair: Omit<Chair, 'uid'>): Promise<string> {
  const { ref, set, serverTimestamp, base, uid } = await inTime(getLine());
  for (let i = 0; ; i++) {
    const code = newCode();
    try {
      await inTime(set(ref(base, `rooms/${code}`), { made: serverTimestamp(), build: buildPrint(), kind, clock, seats: { host: { uid, ...chair } } }));
      return code;
    } catch (error) {
      // That code is in use. Try another.
      if (!denied(error) || i > 4) throw error;
    }
  }
}

export interface RoomLine {
  /** The server's clock, which both phones share. */
  now: () => number;
  sit: (chair: Omit<Chair, 'uid'>) => Promise<boolean>;
  /** Adds a move. `choose` sees the room as it is at that moment, and may decide there's nothing to add after all. */
  act: (choose: (room: Room) => string | null) => Promise<void>;
  shout: (what: number) => void;
  leave: () => Promise<void>;
  close: () => void;
}

interface Raw extends Omit<Room, 'log'> { log?: Record<string, Entry>; here?: Partial<Record<Seat, unknown>>; say?: View['say'] }

/** Joins a room by code and keeps up with it until `close`. */
export async function openRoom(code: string, onView: (view: View) => void, onTrouble: (why: Trouble) => void, onLine: (up: boolean) => void): Promise<RoomLine> {
  const { ref, onValue, set, remove, onDisconnect, serverTimestamp, base, uid, now } = await inTime(getLine());
  const at = (path = '') => ref(base, `rooms/${code}${path}`);
  let raw: Raw | null = null;
  let view: View | null = null;
  /** Moves on their way out. The database shows them here right away with a guessed time, but they only count once it agrees. */
  const sending = new Set<string>();
  let present = false;
  let up = false;

  const markHere = (seat: Seat) => {
    if (!up) return;
    present = true;
    onDisconnect(at(`/here/${seat}`)).set(false).then(() => set(at(`/here/${seat}`), true)).catch(() => { /* the room closed */ });
  };
  const build = () => {
    if (!raw) return;
    const log: Entry[] = [];
    for (let n = 0; ; n++) {
      const entry = raw.log?.[key(n)];
      if (!entry || sending.has(key(n))) break;
      log.push(entry);
    }
    const mine = raw.seats.host.uid === uid ? 'host' : raw.seats.guest?.uid === uid ? 'guest' : null;
    // A room that hasn't changed stays the same object, so nothing gets worked out twice.
    const same = view && view.room.log.length === log.length && view.room.seats.guest?.uid === raw.seats.guest?.uid;
    const room = same ? view!.room : { made: raw.made, build: raw.build, kind: raw.kind, clock: raw.clock, seats: raw.seats, log };
    view = { room, mine, here: { host: raw.here?.host === true, guest: raw.here?.guest === true }, say: raw.say ?? {} };
    if (mine && !present) markHere(mine);
    onView(view);
  };

  const late = setTimeout(() => { if (!raw) onTrouble('offline'); }, 12_000);
  const stops = [
    onValue(at(), (snap) => {
      const next = snap.val() as Raw | null;
      if (!next?.seats?.host) { onTrouble('gone'); return; }
      if (next.build !== buildPrint()) { onTrouble('version'); return; }
      raw = next;
      build();
    }, () => onTrouble('full')),
    onValue(ref(base, '.info/connected'), (snap) => {
      up = snap.val() === true;
      onLine(up);
      present = false;
      if (up && view?.mine) markHere(view.mine);
    }),
  ];

  return {
    now,
    sit: async (chair) => {
      try { await inTime(set(at('/seats/guest'), { uid, ...chair })); return true; } catch (error) { if (denied(error)) return false; throw error; }
    },
    act: async (choose) => {
      // The other side may add a move first. Then the database turns this one down, and it's worth another look.
      for (let i = 0; i < 5; i++) {
        if (!view?.mine) return;
        const { log } = view.room;
        const move = choose(view.room);
        const n = key(log.length);
        if (move === null || sending.has(n)) return;
        sending.add(n);
        try {
          await set(at(`/log/${n}`), { by: view.mine, at: serverTimestamp(), do: move, after: log.length ? key(log.length - 1) : '' });
          return;
        } catch (error) {
          if (!denied(error)) throw error;
        } finally {
          sending.delete(n);
          build();
        }
        // Give the move that won a moment to get here.
        await new Promise((r) => setTimeout(r, 120));
      }
    },
    shout: (what) => { if (view?.mine) void set(at(`/say/${view.mine}`), { what, at: serverTimestamp() }).catch(() => { /* only a reaction */ }); },
    leave: async () => {
      const seat = view?.mine;
      if (!seat) return;
      await onDisconnect(at(`/here/${seat}`)).cancel();
      if (seat === 'host') await remove(at());
      else { await remove(at('/here/guest')); await remove(at('/seats/guest')); }
    },
    close: () => {
      clearTimeout(late);
      stops.forEach((stop) => stop());
      if (view?.mine && present) void set(at(`/here/${view.mine}`), false).catch(() => { /* the room closed */ });
    },
  };
}
