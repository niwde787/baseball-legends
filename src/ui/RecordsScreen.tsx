import { useCallback, useEffect, useState } from 'react';
import { googleSignIn } from '../net/config';
import { hasRooms, LOCAL } from '../net/line';
import { eraseMe, games, keepWithGoogle, loadBoard, pct, RANKED, ranked, title, type Board, type Order, type Row } from '../net/records';
import { Badge } from './art';
import { go, goRoom } from './route';

/** .625, the way baseball writes it. */
const average = (n: number) => (n >= 1 ? '1.000' : n.toFixed(3).slice(1));
const when = (at: number) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function RecordsScreen() {
  const [board, setBoard] = useState<Board | null>(null);
  const [failed, setFailed] = useState(false);
  const [order, setOrder] = useState<Order>('wins');
  const load = useCallback(() => { loadBoard().then((b) => { setBoard(b); setFailed(false); }, () => setFailed(true)); }, []);
  useEffect(() => { if (hasRooms) load(); }, [load]);

  if (!hasRooms || failed) return (
    <div className="mx-auto max-w-xl py-12">
      <h1 className="text-4xl" role="status">{failed ? 'Couldn’t load the leaderboard' : 'No leaderboard here'}</h1>
      <p className="mt-3 text-lg text-dim">{failed ? 'Check your internet connection, then try again.' : 'This copy of the game can’t go online.'}</p>
      <button className="btn btn-main mt-6" onClick={failed ? load : () => go('home')}>{failed ? 'Try again' : 'Back to the start'}</button>
    </div>
  );
  if (!board) return <p role="status" className="py-16 text-center text-xl text-dim">Loading the leaderboard</p>;

  const list = ranked(board.rows, order);
  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-4xl sm:text-5xl">Leaderboard</h1><p className="mt-2 max-w-[52ch] text-lg text-dim">Only games against a friend count. Play {RANKED} to be ranked.</p></div>
        <button className="btn btn-main" onClick={() => goRoom('')}>Play a friend</button>
      </div>
      <MyRecord board={board} rank={list.findIndex((r) => r.uid === board.uid) + 1} onChange={load} />
      <section aria-labelledby="standings">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="standings" className="text-2xl">Top players</h2>
          <div role="group" aria-label="Rank by" className="chips">{([['wins', 'Wins'], ['pct', 'Win %'], ['series', 'Series']] as const).map(([id, label]) => <button key={id} className="chip" aria-pressed={order === id} onClick={() => setOrder(id)}>{label}</button>)}</div>
        </div>
        {list.length ? <><Podium rows={list.slice(0, 3)} order={order} /><Standings rows={list} me={board.uid} /></> : <p className="glass rounded-2xl p-6 text-lg text-dim">Nobody has played {RANKED} games yet. The first spot is open.</p>}
      </section>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section aria-labelledby="rivals" className="min-w-0">
          <h2 id="rivals" className="mb-3 text-2xl">You against friends</h2>
          {board.rivals.length ? (
            <ul className="glass divide-y divide-rail rounded-2xl px-4">
              {board.rivals.map((r) => <li key={r.uid} className="flex items-center gap-3 py-3"><Badge name={r.team} size={36} /><p className="min-w-0 flex-1"><span className="block truncate text-lg font-semibold">{r.name}</span><span className="text-dim">{r.w === r.l ? 'All even' : r.w > r.l ? 'You lead' : `${r.name} leads`}</span></p><p className="num text-2xl">{r.w}-{r.l}</p></li>)}
            </ul>
          ) : <p className="glass rounded-2xl p-5 text-dim">Finish a game with a friend and your head-to-head record starts here.</p>}
        </section>
        <section aria-labelledby="past" className="min-w-0">
          <h2 id="past" className="mb-3 text-2xl">Your last games</h2>
          {board.past.length ? (
            <ol className="glass divide-y divide-rail rounded-2xl px-4">
              {board.past.slice(0, 15).map((g) => <li key={g.id} className="flex items-center gap-3 py-3"><span className={`num grid size-9 shrink-0 place-items-center rounded-lg text-lg ${g.won ? 'bg-gold text-navy' : 'bg-plate text-dim'}`} aria-label={g.won ? 'Win' : 'Loss'}>{g.won ? 'W' : 'L'}</span><p className="min-w-0 flex-1"><span className="block truncate font-semibold">{g.mine.team} vs. {g.theirs.name}’s {g.theirs.team}</span><span className="text-sm text-dim">{when(g.at)}{g.series ? `, ${g.won ? 'won' : 'lost'} the series` : ''}</span></p><p className="num text-xl">{g.score}</p></li>)}
            </ol>
          ) : <p className="glass rounded-2xl p-5 text-dim">No games yet.</p>}
        </section>
      </div>
    </div>
  );
}

function MyRecord({ board, rank, onChange }: { board: Board; rank: number; onChange: () => void }) {
  const { me, account } = board;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const google = async () => {
    setBusy(true);
    try {
      const how = await keepWithGoogle();
      if (how === 'switched') { location.reload(); return; }
      if (how === 'kept') { setNote('Your record is saved to your Google account.'); onChange(); }
    } catch { setNote('Google sign-in didn’t work. Your record is still safe on this phone.'); }
    setBusy(false);
  };
  const erase = async () => {
    if (!confirm('Take yourself off the leaderboard? Your wins and losses start over at zero.')) return;
    try { await eraseMe(); setNote('You’re off the leaderboard.'); onChange(); } catch { setNote('That didn’t work. Try again in a moment.'); }
  };
  return (
    <section aria-label="Your record" className="glass rounded-2xl p-4 sm:p-5">
      {me ? (
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <div className="flex min-w-0 flex-1 basis-60 items-center gap-4"><Badge name={me.team} size={60} /><div className="min-w-0"><h2 className="truncate text-3xl">{me.name}</h2><p className="text-lg text-gold">{title(me)}{rank ? `, No. ${rank}` : ''}</p></div></div>
          <dl className="flex gap-6">{([['Won', me.w], ['Lost', me.l], ['Win %', average(pct(me))], ['Series', me.s]] as const).map(([label, value]) => <div key={label}><dd className="num text-3xl leading-none">{value}</dd><dt className="mt-1 text-sm text-dim">{label}</dt></div>)}</dl>
        </div>
      ) : <p className="text-lg">You haven’t finished a game against a friend yet.</p>}
      {me && games(me) < RANKED && <p className="mt-3 text-dim">{RANKED - games(me)} more {RANKED - games(me) === 1 ? 'game' : 'games'} until you’re ranked.</p>}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rail pt-3">
        {account ? <p className="text-dim">Saved to {account}. Only you can see this.</p>
          : googleSignIn || LOCAL ? <button className="btn btn-line" disabled={busy} onClick={google}>Keep my record with Google</button>
          : <p className="text-dim">Your record belongs to this phone and browser.</p>}
        {me && <button className="min-h-11 text-sm text-dim underline underline-offset-4" onClick={erase}>Erase my record</button>}
      </div>
      {note && <p role="status" className="mt-2 font-semibold text-gold">{note}</p>}
    </section>
  );
}

const headline = (r: Row, order: Order) => (order === 'pct' ? average(pct(r)) : order === 'series' ? `${r.s} series` : `${r.w} ${r.w === 1 ? 'win' : 'wins'}`);

/** First place stands in the middle, a step up. On a phone it simply comes first. */
function Podium({ rows, order }: { rows: Row[]; order: Order }) {
  const place = ['sm:order-2 sm:pb-9', 'sm:order-1', 'sm:order-3'];
  return (
    <ol className="mb-4 grid items-end gap-3 sm:grid-cols-3">
      {rows.map((r, i) => (
        <li key={r.uid} className={`flex items-center gap-4 rounded-2xl p-4 sm:flex-col sm:text-center ${place[i]} ${i === 0 ? 'bg-gold text-navy' : 'bg-panel ring-1 ring-rail'}`}>
          <span className="num text-4xl leading-none">{i + 1}</span>
          <span className={i === 0 ? 'rounded-xl bg-navy p-1.5' : ''}><Badge name={r.team} size={52} /></span>
          <p className="min-w-0 flex-1 sm:w-full"><span className="block truncate text-xl font-bold">{r.name}</span><span className={i === 0 ? '' : 'text-dim'}>{title(r)}</span></p>
          <p className="num text-2xl">{headline(r, order)}</p>
        </li>
      ))}
    </ol>
  );
}

function Standings({ rows, me }: { rows: Row[]; me: string }) {
  return (
    <div className="glass overflow-x-auto rounded-2xl">
      <table className="w-full text-left">
        <thead className="text-sm text-dim"><tr><th className="py-3 pl-4 font-medium">Rank</th><th className="py-3 pl-3 font-medium">Player</th>{['W', 'L', 'Win %', 'Series'].map((h) => <th key={h} className={`px-2 text-right font-medium whitespace-nowrap last:pr-4 ${h === 'Series' ? 'hidden sm:table-cell' : ''}`}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-rail">
          {rows.map((r, i) => (
            <tr key={r.uid} className={r.uid === me ? 'bg-stitch/20' : ''} aria-current={r.uid === me || undefined}>
              <td className="num w-14 py-2.5 pl-4 text-xl text-dim">{i + 1}</td>
              <td className="w-full max-w-0 py-2.5 pr-2 pl-3"><span className="block truncate font-semibold">{r.name}{r.uid === me ? ' (you)' : ''}</span><span className="block truncate text-sm text-dim">{title(r)}</span></td>
              <td className="num px-2 text-right text-lg">{r.w}</td><td className="num px-2 text-right text-lg">{r.l}</td><td className="num px-2 text-right text-lg last:pr-4">{average(pct(r))}</td><td className="num hidden px-2 pr-4 text-right text-lg sm:table-cell">{r.s}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
