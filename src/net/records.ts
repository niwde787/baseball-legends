import { roomSeries, seatOf, type Room, type RoomState, type Seat } from '../engine/room';
import { seriesWinner } from '../engine/series';
import { denied, getLine, inTime } from './line';

/**
 * Wins and losses against friends. Both phones work out a game the moment it starts, so both report it right then, and
 * walking away from a loss doesn't undo it. It's added to the records once it has been watched.
 */
export interface Tally { name: string; team: string; w: number; l: number; s: number; at: number }
export interface Row extends Tally { uid: string }
interface Side { uid: string; name: string; team: string }
interface Result { room: string; pair: string; at: number; host: Side; guest: Side; say: Partial<Record<Seat, string>>; done?: true | 'skip' }
export interface PastGame { id: string; at: number; won: boolean; series: boolean; score: string; mine: Side; theirs: Side }
export interface Rival { uid: string; name: string; team: string; w: number; l: number }

const DAY = 86_400_000;
const CAP = 14;
/** Long enough for the slowest game. After this, a game nobody finished watching counts anyway. */
const OVER = 25 * 60_000;

export const games = (t: Pick<Tally, 'w' | 'l'>) => t.w + t.l;
export const pct = (t: Pick<Tally, 'w' | 'l'>) => (games(t) ? t.w / games(t) : 0);
/** It takes this many games to be ranked, so nobody leads at 1-0. */
export const RANKED = 5;

export function title(t: Pick<Tally, 'w' | 'l'>): string {
  const n = games(t);
  if (n < RANKED) return 'Rookie';
  if (n >= 40 && pct(t) >= 0.6) return 'Hall of Famer';
  if (n >= 20 && pct(t) >= 0.6) return 'MVP';
  if (n >= 10 && pct(t) >= 0.55) return 'All-Star';
  return 'Everyday player';
}

export const resultId = (code: string, room: Room, match: number, game: number) => `${code}${room.made.toString(36)}m${match}g${game}`;

/** How the latest game comes out, as both phones should report it. */
export function verdict(state: RoomState): string {
  const series = roomSeries(state);
  const { result, home } = series.games.at(-1)!;
  const [host, guest] = seatOf(state.match, home) === 'host' ? [result.home.runs, result.away.runs] : [result.away.runs, result.home.runs];
  return `${host > guest ? 'host' : 'guest'}:${host}-${guest}${state.kind === 'series' && seriesWinner(series) !== null ? ':S' : ''}`;
}

export async function reportGame(code: string, room: Room, state: RoomState, seat: Seat): Promise<string> {
  const { ref, update, serverTimestamp, base, uid } = await getLine();
  const id = resultId(code, room, state.match, state.games.length);
  const say = verdict(state);
  const side = (s: Seat): Side => { const { uid: who, name, team } = room.seats[s]!; return { uid: who, name, team }; };
  const [host, guest] = [side('host'), side('guest')];
  const list = { [`mine/${uid}/${id}`]: serverTimestamp() };
  try {
    await update(ref(base), { ...list, [`results/${id}`]: { room: code, pair: [host.uid, guest.uid].toSorted((a, b) => (a < b ? -1 : 1)).join('_'), at: serverTimestamp(), host, guest, say: { [seat]: say } } });
  } catch (error) {
    if (!denied(error)) throw error;
    // The other phone got there first, or this one already did.
    await update(ref(base), { ...list, [`results/${id}/say/${seat}`]: say }).catch((e: unknown) => { if (!denied(e)) throw e; });
  }
  return id;
}

/** Adds a game to both players' records. Either phone can do it, and it only ever happens once. */
export async function countGame(id: string): Promise<void> {
  const { ref, get, update, serverTimestamp, base, now } = await getLine();
  const read = async <T>(path: string) => (await get(ref(base, path))).val() as T | null;
  const result = await read<Result>(`results/${id}`);
  if (!result || result.done || !result.say.host || result.say.host !== result.say.guest) return;
  const [won, , clinched] = result.say.host.split(':');
  const [host, guest, pair] = await Promise.all([
    read<Tally>(`players/${result.host.uid}`), read<Tally>(`players/${result.guest.uid}`),
    read<{ w?: Record<string, number>; day: number; today: number }>(`pairs/${result.pair}`),
  ]);
  const day = Math.floor(now() / DAY);
  const today = pair?.day === day ? pair.today + 1 : 1;
  const one = (test: boolean) => (test ? 1 : 0);
  const tally = (side: Side, old: Tally | null, seat: Seat) => ({
    name: side.name, team: side.team, last: id, at: serverTimestamp(),
    w: (old?.w ?? 0) + one(won === seat), l: (old?.l ?? 0) + one(won !== seat), s: (old?.s ?? 0) + one(won === seat && !!clinched),
  });
  const change = today > CAP ? { [`results/${id}/done`]: 'skip' } : {
    [`results/${id}/done`]: true,
    [`players/${result.host.uid}`]: tally(result.host, host, 'host'),
    [`players/${result.guest.uid}`]: tally(result.guest, guest, 'guest'),
    [`pairs/${result.pair}`]: {
      last: id, day, today,
      w: { [result.host.uid]: (pair?.w?.[result.host.uid] ?? 0) + one(won === 'host'), [result.guest.uid]: (pair?.w?.[result.guest.uid] ?? 0) + one(won === 'guest') },
    },
  };
  await update(ref(base), change).catch((error: unknown) => { if (!denied(error)) throw error; /* the other phone counted it */ });
}

const rivalry = async (pairs: readonly { theirs: Side; mine: Side }[]): Promise<Rival[]> => {
  const { ref, get, base } = await getLine();
  const seen = new Map(pairs.map((p) => [p.theirs.uid, p] as const).toReversed());
  const list = await Promise.all([...seen.values()].map(async ({ theirs, mine }) => {
    const pair = [mine.uid, theirs.uid].toSorted((a, b) => (a < b ? -1 : 1)).join('_');
    const w = ((await get(ref(base, `pairs/${pair}/w`))).val() ?? {}) as Record<string, number>;
    return { ...theirs, w: w[mine.uid] ?? 0, l: w[theirs.uid] ?? 0 };
  }));
  return list.filter((r) => r.w + r.l > 0).toSorted((a, b) => b.w + b.l - (a.w + a.l));
};

export async function headToHead(mine: Side, theirs: Side): Promise<Rival | null> {
  return (await rivalry([{ mine, theirs }]))[0] ?? null;
}

export interface Board { uid: string; account: string | null; me: Tally | null; rows: Row[]; past: PastGame[]; rivals: Rival[] }

export async function loadBoard(): Promise<Board> {
  const { ref, get, query, orderByChild, orderByValue, limitToLast, base, uid, login, now } = await inTime(getLine());
  const list = ((await inTime(get(query(ref(base, `mine/${uid}`), orderByValue(), limitToLast(30))))).val() ?? {}) as Record<string, number>;
  const found = await Promise.all(Object.keys(list).map(async (id) => ({ id, result: (await get(ref(base, `results/${id}`))).val() as Result | null })));
  for (const { id, result } of found) {
    if (!result || result.done || now() - result.at < OVER) continue;
    await countGame(id).catch(() => { /* next time */ });
    result.done = true;
  }
  const past = found.flatMap(({ id, result }): PastGame[] => {
    if (result?.done !== true || !result.say.host || result.say.host !== result.say.guest) return [];
    const [won, score, clinched] = result.say.host.split(':') as [Seat, string, string?];
    const host = result.host.uid === uid;
    return [{ id, at: result.at, won: won === (host ? 'host' : 'guest'), series: !!clinched, score: host ? score : score.split('-').toReversed().join('-'), mine: host ? result.host : result.guest, theirs: host ? result.guest : result.host }];
  }).toSorted((a, b) => b.at - a.at);
  const [all, mine, rivals] = await Promise.all([
    get(query(ref(base, 'players'), orderByChild('w'), limitToLast(100))), get(ref(base, `players/${uid}`)), rivalry(past),
  ]);
  const rows = Object.entries((all.val() ?? {}) as Record<string, Tally>).map(([who, t]) => ({ uid: who, ...t }));
  return { uid, account: login.currentUser?.isAnonymous === false ? login.currentUser.email ?? 'Google' : null, me: mine.val() as Tally | null, rows, past, rivals };
}

export type Order = 'wins' | 'pct' | 'series';
export const ranked = (rows: readonly Row[], order: Order): Row[] => rows.filter((r) => games(r) >= RANKED).toSorted((a, b) =>
  (order === 'pct' ? pct(b) - pct(a) : order === 'series' ? b.s - a.s : b.w - a.w) || pct(b) - pct(a) || b.w - a.w || a.name.localeCompare(b.name));

/** Takes this player off the leaderboard. Their next game starts a new record. */
export async function eraseMe(): Promise<void> {
  const { ref, remove, base, uid } = await getLine();
  await inTime(remove(ref(base, `players/${uid}`)));
}

/**
 * Ties the record on this phone to a Google account. If that account already has a record from another phone, this phone
 * switches to it. The email stays with Firebase's sign-in and is never written to the database.
 */
export async function keepWithGoogle(): Promise<'kept' | 'switched' | 'closed'> {
  const { auth, login } = await getLine();
  const google = new auth.GoogleAuthProvider();
  try {
    await auth.linkWithPopup(login.currentUser!, google);
    return 'kept';
  } catch (error) {
    const { code } = error as { code?: string };
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'closed';
    const credential = code === 'auth/credential-already-in-use' ? auth.GoogleAuthProvider.credentialFromError(error as Parameters<typeof auth.GoogleAuthProvider.credentialFromError>[0]) : null;
    if (!credential) throw error;
    await auth.signInWithCredential(login, credential);
    return 'switched';
  }
}
