import { getLine, inTime } from './line';

/**
 * The email a player gives before the first game. It's kept on their device, and in the database next to the id their
 * record uses. The database lets nobody else read it: only that player, and whoever runs the game.
 */
const SAVED = 'baseball-legends-email';
interface Kept { email: string; /** The database has it too. */ sent?: true }

/** Catches a missing ending, like ana@gmail, which browsers let through. */
export const looksRight = (email: string) => email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email);
const clean = (email: string) => email.trim().toLowerCase();

let kept: Kept | null = null;
try {
  const found = JSON.parse(localStorage.getItem(SAVED) ?? 'null') as Kept | null;
  if (found && typeof found.email === 'string' && looksRight(found.email)) kept = found;
} catch { /* ask again */ }
const write = (next: Kept | null) => {
  kept = next;
  try { if (next) localStorage.setItem(SAVED, JSON.stringify(next)); else localStorage.removeItem(SAVED); } catch { /* not saved */ }
};

export const myEmail = (): string => kept?.email ?? '';

/** Puts the email in the database. If that fails, the game goes on and it tries again next time. */
export async function sendEmail(): Promise<void> {
  const now = kept;
  if (!now || now.sent) return;
  try {
    const { ref, set, base, uid, serverTimestamp } = await inTime(getLine());
    await inTime(set(ref(base, `emails/${uid}`), { email: now.email, at: serverTimestamp() }));
    if (kept === now) write({ email: now.email, sent: true });
  } catch { /* next time */ }
}

export function keepEmail(email: string): void {
  if (clean(email) === myEmail()) return;
  write({ email: clean(email) });
  void sendEmail();
}

/** This device has become somebody else, so what the database holds for them has to be written again. */
export const newOwner = (email: string): void => write({ email: clean(email) });

/** Takes the email out of the database. The game asks for one again next time it opens. */
export async function removeEmail(): Promise<void> {
  const { ref, remove, base, uid } = await inTime(getLine());
  await inTime(remove(ref(base, `emails/${uid}`)));
  write(null);
}
/** Forgets it on this device only. */
export const forgetEmail = (): void => write(null);
