import { useState, type FormEvent } from 'react';
import { keepEmail, looksRight, myEmail } from '../net/email';
import { games, loadBoard } from '../net/records';
import { EmailForm } from './Account';
import { HeroLogo } from './Home';

/** The first thing anyone sees: an email to go with their record, then the game. */
export function Welcome({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [trouble, setTrouble] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [losing, setLosing] = useState(0);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!looksRight(email.trim())) { setTrouble(true); return; }
    keepEmail(email);
    onDone();
  };
  return (
    <div className="mx-auto grid min-h-[calc(100svh-9rem)] max-w-lg content-center gap-5 py-6">
      <HeroLogo small />
      <div className="glass hero-rise relative z-10 rounded-2xl p-5 sm:p-7">
        {signingIn ? (
          <EmailForm way="in" onlyThis losing={losing} onWay={() => setSigningIn(false)} onSaved={() => { /* the page loads again */ }} />
        ) : (
          <form onSubmit={submit} noValidate>
            <h1 className="text-3xl leading-tight sm:text-4xl">Welcome to Baseball Legends</h1>
            <p className="mt-3 text-lg">Enter your email to start playing.</p>
            <label className="mt-5 block"><span className="mb-1 block font-semibold">Email</span><input className="field text-lg" type="email" name="email" autoComplete="email" autoCapitalize="none" spellCheck={false} aria-invalid={trouble || undefined} aria-describedby="welcome-why" value={email} onChange={(e) => { setEmail(e.target.value); setTrouble(false); }} /></label>
            {trouble && <p role="alert" className="mt-2 font-semibold text-gold">Check the email address. It should look like name@example.com.</p>}
            <button className="btn btn-main mt-4 w-full text-lg">Continue</button>
            <p id="welcome-why" className="mt-4 text-dim">We keep it with your record and may send you news about the game. Other players never see it. You can remove it on the Leaderboard screen.</p>
            <button type="button" className="mt-2 min-h-11 text-dim underline underline-offset-4 hover:text-chalk" onClick={() => { setSigningIn(true); loadBoard().then((b) => setLosing(b.me ? games(b.me) : 0), () => { /* offline */ }); }}>Saved a record with a password? Sign in</button>
          </form>
        )}
      </div>
    </div>
  );
}

export const needsWelcome = () => !myEmail();
