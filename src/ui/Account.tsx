import { useState, type FormEvent } from 'react';
import { myEmail, removeEmail } from '../net/email';
import { emailSignIn, googleSignIn } from '../net/config';
import { LOCAL } from '../net/line';
import { changeEmail, confirmEmail, deleteAccount, games, keepWithEmail, keepWithGoogle, MIN_PASSWORD, resetPassword, signInWithEmail, signOut, type Board, type Snag } from '../net/records';
import { savedRoom } from '../net/rooms';

type Way = 'new' | 'in';
const SNAGS: Readonly<Record<Snag, string>> = {
  stale: 'To be safe, sign out and sign back in first. Then try that again.',
  taken: 'That email already has a record. Sign in to use it here.',
  wrong: 'That email and password don’t match a saved record. If you saved yours with Google, use Google on the Leaderboard screen.',
  email: 'Check the email address. Something in it isn’t right.',
  password: `Use a password with at least ${MIN_PASSWORD} characters.`,
  often: 'Too many tries for now. Wait a few minutes, then try again.',
  off: 'Saving with email isn’t turned on yet.',
  other: 'That didn’t work. Check your internet connection, then try again.',
};
const link = 'min-h-11 text-dim underline underline-offset-4 hover:text-chalk';

/** Where your record is kept: on this phone, or with an email address or Google account that works on any of them. */
export function Account({ board, onNote, onChange }: { board: Board; onNote: (text: string | null) => void; onChange: () => void }) {
  const [way, setWay] = useState<Way | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>) => { setBusy(true); onNote(null); try { await work(); } catch { onNote(SNAGS.other); } setBusy(false); };
  const { account, withPassword, confirmed, me } = board;
  if (account) return (
    <div>
      <p>Saved to <span className="font-semibold break-all">{account}</span>. <span className="text-dim">Other players can’t see it.</span></p>
      {!confirmed && <p className="mt-2 max-w-[60ch] text-dim">We emailed you a link to confirm the address. Open it so you can reset your password if you ever forget it. If it isn’t there, check your spam.</p>}
      <div className="mt-1 flex flex-wrap gap-x-5">
        {!confirmed && <button className={link} disabled={busy} onClick={() => run(async () => { const snag = await confirmEmail(); onNote(snag ? SNAGS[snag] : 'Sent. It can take a minute to arrive.'); })}>Send the link again</button>}
        {withPassword && <button className={link} disabled={busy} onClick={() => {
          const next = prompt('New email address', account)?.trim();
          if (next && next !== account) void run(async () => { const snag = await changeEmail(next); onNote(snag ? SNAGS[snag] : `Open the link we sent to ${next} to finish. Then sign in with that address.`); });
        }}>Change email</button>}
        <button className={link} disabled={busy} onClick={() => {
          if (confirm(`Sign out on this device? Your record stays with ${account}.${savedRoom() ? ' You’ll lose your seat in your friend’s game.' : ''}`)) void run(async () => { await signOut(); location.reload(); });
        }}>Sign out</button>
        <button className={link} disabled={busy} onClick={() => {
          if (confirm(`Delete your account? This removes ${account} and your wins and losses for good.`)) void run(async () => {
            if (await deleteAccount() === 'done') location.reload(); else onNote(SNAGS.stale);
          });
        }}>Delete my account</button>
      </div>
    </div>
  );
  const google = googleSignIn || LOCAL;
  if (!emailSignIn && !google) return <p className="text-dim">Your record belongs to this phone and browser.</p>;
  if (way) return <EmailForm key={way} way={way} losing={me ? games(me) : 0} onWay={setWay} onSaved={() => { setWay(null); onNote('Your record is saved. Sign in with this email on any device to pick it up.'); onChange(); }} />;
  return (
    <div>
      <p>Playing as <span className="font-semibold break-all">{myEmail()}</span>. <button className={link} disabled={busy} onClick={() => {
        if (confirm('Remove this email? The game will ask for one again before you play.')) void run(async () => { await removeEmail(); location.reload(); });
      }}>Remove or change it</button></p>
      <p className="mt-1 max-w-[60ch] text-dim">Add a password to use {me ? 'this record' : 'your record'} on another device, or to keep it if you clear your browser.</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        {emailSignIn && <button className="btn btn-main" onClick={() => { onNote(null); setWay('new'); }}>Add a password</button>}
        {google && <button className="btn btn-line" disabled={busy} onClick={() => run(async () => {
          const how = await keepWithGoogle();
          if (how === 'switched') location.reload();
          if (how === 'kept') { onNote('Your record is saved to your Google account.'); onChange(); }
        })}>Use Google instead</button>}
        {emailSignIn && <button className={link} onClick={() => { onNote(null); setWay('in'); }}>Already added one? Sign in</button>}
      </div>
    </div>
  );
}

export function EmailForm({ way, losing, onlyThis = false, onWay, onSaved }: { way: Way; losing: number; /** There's no switching to the other form. */ onlyThis?: boolean; onWay: (way: Way | null) => void; onSaved: () => void }) {
  const [email, setEmail] = useState(myEmail);
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const making = way === 'new';
  const attempt = async (work: () => Promise<Snag | null>, then: () => void) => {
    setBusy(true); setTrouble(null);
    const snag = await work().catch((): Snag => 'other');
    if (snag) setTrouble(SNAGS[snag]); else then();
    setBusy(false);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const address = email.trim();
    if (making) void attempt(() => keepWithEmail(address, password), onSaved);
    else void attempt(() => signInWithEmail(address, password), () => location.reload());
  };
  return (
    <form onSubmit={submit} className="max-w-md space-y-3" aria-label={making ? 'Add a password' : 'Sign in'}>
      <h3 className="text-xl font-bold">{making ? 'Add a password to your record' : 'Sign in to your record'}</h3>
      {!making && losing > 0 && <p className="text-dim">This device has a record of its own, {losing} {losing === 1 ? 'game' : 'games'}. It won’t be added to the one you sign in to, and you won’t be able to get back to it. To keep it, add a password to it with a different email first.</p>}
      {!making && savedRoom() && <p className="text-dim">You’ll lose your seat in your friend’s game.</p>}
      <label className="block"><span className="mb-1 block font-semibold">Email</span><input className="field" type="email" name="email" required autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <div>
        <label htmlFor="record-password" className="mb-1 block font-semibold">Password</label>
        <div className="flex gap-2">
          <input id="record-password" className="field min-w-0 flex-1" type={shown ? 'text' : 'password'} name="password" required minLength={making ? MIN_PASSWORD : undefined} autoComplete={making ? 'new-password' : 'current-password'} aria-describedby={making ? 'record-password-rule' : undefined} value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" className="btn btn-line shrink-0" aria-pressed={shown} aria-label="Show password" onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'}</button>
        </div>
        {making && <p id="record-password-rule" className="mt-1 text-sm text-dim">At least {MIN_PASSWORD} characters. Use a new one, not your email’s password.</p>}
      </div>
      {trouble && <p role="alert" className="font-semibold text-gold">{trouble}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-main" disabled={busy}>{making ? 'Save my record' : 'Sign in'}</button>
        <button type="button" className="btn btn-line" disabled={busy} onClick={() => onWay(null)}>Cancel</button>
      </div>
      <div className="flex flex-wrap gap-x-5">
        {!onlyThis && <button type="button" className={link} onClick={() => onWay(making ? 'in' : 'new')}>{making ? 'Already added one? Sign in' : 'Add a password to this record instead'}</button>}
        {!making && <button type="button" className={link} disabled={busy} onClick={() => {
          if (!email.trim()) { setTrouble('Type your email first, then tap this again.'); return; }
          void attempt(() => resetPassword(email.trim()), () => setTrouble('If that email has a record, a link to choose a new password is on its way. Check your spam too.'));
        }}>Forgot your password?</button>}
      </div>
    </form>
  );
}
