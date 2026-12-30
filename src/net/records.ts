import { roomSeries, seatOf, type Room, type RoomState, type Seat } from '../engine/room';
import { seriesWinner } from '../engine/series';
import { denied, getLine, inTime } from './line';
import { forgetEmail, keepEmail, looksRight, myEmail, newOwner, removeEmail } from './email';
import { saveRoom } from './rooms';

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

export interface Board { uid: string; account: string | null; withPassword: boolean; confirmed: boolean; me: Tally | null; rows: Row[]; past: PastGame[]; rivals: Rival[] }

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
  // Someone may have opened the link in their email since last time.
  if (login.currentUser?.email && !login.currentUser.emailVerified) await login.currentUser.reload().catch(() => { /* next time */ });
  // The address someone signs in with is the one to keep.
  if (login.currentUser?.email) keepEmail(login.currentUser.email);
  const rows = Object.entries((all.val() ?? {}) as Record<string, Tally>).map(([who, t]) => ({ uid: who, ...t }));
  return { uid, account: login.currentUser?.isAnonymous === false ? login.currentUser.email ?? 'Google' : null, withPassword: login.currentUser?.providerData.some((p) => p.providerId === 'password') ?? false, confirmed: login.currentUser?.emailVerified ?? false, me: mine.val() as Tally | null, rows, past, rivals };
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
 * switches to it.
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
    const before = myEmail();
    if (before) await removeEmail().catch(() => { /* it goes with the old record */ });
    const { user } = await auth.signInWithCredential(login, credential);
    newOwner(user.email ?? before);
    saveRoom('');
    return 'switched';
  }
}

export const MIN_PASSWORD = 8;
/** What went wrong with an email or password, or nothing if it worked. */
export type Snag = 'stale' | 'taken' | 'wrong' | 'email' | 'password' | 'often' | 'off' | 'other';
const SNAGS: Readonly<Record<string, Snag>> = {
  'auth/requires-recent-login': 'stale', 'auth/user-token-expired': 'stale', 'auth/invalid-new-email': 'email',
  'auth/email-already-in-use': 'taken', 'auth/credential-already-in-use': 'taken',
  'auth/invalid-credential': 'wrong', 'auth/wrong-password': 'wrong', 'auth/user-not-found': 'wrong', 'auth/invalid-login-credentials': 'wrong',
  'auth/invalid-email': 'email', 'auth/missing-email': 'email', 'auth/weak-password': 'password', 'auth/missing-password': 'password',
  'auth/password-does-not-meet-requirements': 'password', 'auth/too-many-requests': 'often', 'auth/quota-exceeded': 'often',
  'auth/operation-not-allowed': 'off', 'auth/admin-restricted-operation': 'off',
};
async function tried(work: () => Promise<unknown>): Promise<Snag | null> {
  try { await inTime(work()); return null; } catch (error) { return SNAGS[(error as { code?: string }).code ?? ''] ?? 'other'; }
}

/**
 * Ties the record on this phone to an email address and password. Firebase keeps the password where nobody can read it.
 * The email it sends only checks that the address was typed right, so a forgotten password can be reset.
 */
export async function keepWithEmail(email: string, password: string): Promise<Snag | null> {
  if (!looksRight(email)) return 'email';
  if (password.length < MIN_PASSWORD) return 'password';
  const { auth, login } = await getLine();
  const snag = await tried(() => auth.linkWithCredential(login.currentUser!, auth.EmailAuthProvider.credential(email, password)));
  if (!snag) await confirmEmail();
  return snag;
}
export async function confirmEmail(): Promise<Snag | null> {
  const { auth, login } = await getLine();
  return tried(() => auth.sendEmailVerification(login.currentUser!));
}

/** Moves the record to another address, once someone opens the link sent there. */
export async function changeEmail(email: string): Promise<Snag | null> {
  if (!looksRight(email)) return 'email';
  const { auth, login } = await getLine();
  return tried(() => auth.verifyBeforeUpdateEmail(login.currentUser!, email));
}

/** Switches this phone to a record saved from another one. The page has to load again afterward, as somebody else. */
export async function signInWithEmail(email: string, password: string): Promise<Snag | null> {
  const { auth, login } = await getLine();
  const [before, uid] = [myEmail(), login.currentUser?.uid];
  // Whoever this device was won't be back, so their email shouldn't stay behind.
  if (before && login.currentUser?.isAnonymous) await removeEmail().catch(() => { /* never got there */ });
  const snag = await tried(() => auth.signInWithEmailAndPassword(login, email, password));
  if (login.currentUser?.uid === uid) { if (before) keepEmail(before); } else { newOwner(email); saveRoom(''); }
  return snag;
}
export async function resetPassword(email: string): Promise<Snag | null> {
  const { auth, login } = await getLine();
  return tried(() => auth.sendPasswordResetEmail(login, email));
}
export async function signOut(): Promise<void> {
  const { auth, login } = await getLine();
  await auth.signOut(login);
  forgetEmail();
  saveRoom('');
}

/** Deletes the sign-in along with the record. Firebase only allows it soon after signing in, so that's checked before anything goes. */
export async function deleteAccount(): Promise<'done' | 'stale'> {
  const { login } = await getLine();
  const user = login.currentUser!;
  const { authTime } = await user.getIdTokenResult(true);
  if (Date.now() - Date.parse(authTime) > 4 * 60_000) return 'stale';
  await eraseMe();
  await removeEmail().catch(() => { /* it was never sent */ });
  await inTime(user.delete());
  forgetEmail();
  saveRoom('');
  return 'done';
}
