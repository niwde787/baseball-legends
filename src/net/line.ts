import { firebaseConfig } from './config';

/** `VITE_ROOMS=local` points at a database on this computer, for tests. */
export const LOCAL = import.meta.env.VITE_ROOMS === 'local';
const settings = LOCAL ? { apiKey: 'demo', projectId: 'demo-bbl', databaseURL: 'http://127.0.0.1:9000?ns=demo-bbl' } : firebaseConfig;
/** The single-file version can't reach the internet, so it goes without. */
export const hasRooms = !!settings && import.meta.env.MODE !== 'single';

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
  return { ...db, base, auth, login, uid, now: () => Date.now() + offset };
}
let line: ReturnType<typeof connect> | null = null;
export const getLine = () => (line ??= connect().catch((error: unknown) => { line = null; throw error; }));

/** With no connection Firebase waits forever, so this gives up for it. */
export const inTime = <T>(work: Promise<T>): Promise<T> => Promise.race([work, new Promise<never>((_, no) => { setTimeout(() => no(new Error('No answer')), 12_000); })]);
export const denied = (error: unknown) => /permission.denied/i.test(String(error));
