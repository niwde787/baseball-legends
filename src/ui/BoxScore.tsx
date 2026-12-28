import { getPlayer } from '../engine/data/players';
import { formatInnings } from '../engine/stats';
import type { GameResult, TeamResult } from '../engine/types';
import { Badge } from './art';

export function Table({ head, rows, caption, highlight }: { head: string[]; rows: (string | number)[][]; caption: string; highlight?: (row: number) => boolean }) {
  return (
    <div className="overflow-x-auto rounded-xl bg-plate/70" tabIndex={0} role="group" aria-label={caption}>
      <table className="w-full text-right">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-dim">
          <tr>{head.map((h, i) => <th key={h} scope="col" className={`px-2 py-2 font-semibold ${i === 0 ? 'sticky left-0 bg-[#0f1b34] pl-3 text-left' : ''}`}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={`${row[0]}-${r}`} className={`border-t border-rail ${highlight?.(r) ? 'text-gold' : ''}`}>
              {row.map((cell, i) => i === 0
                ? <th key={i} scope="row" className="sticky left-0 max-w-32 truncate min-[360px]:max-w-40 bg-[#0f1b34] py-2 pr-2 pl-3 text-left font-semibold sm:max-w-none">{cell}</th>
                : <td key={i} className="px-2 py-2">{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BoxScore({ result }: { result: GameResult }) {
  return <div className="space-y-8"><TeamBox team={result.away} result={result} /><TeamBox team={result.home} result={result} /></div>;
}

function TeamBox({ team, result }: { team: TeamResult; result: GameResult }) {
  const decision = (id: number) => {
    const own = team === result[result.winner];
    if (own && id === result.winningPitcher) return ' (W)';
    if (!own && id === result.losingPitcher) return ' (L)';
    return own && id === result.savePitcher ? ' (S)' : '';
  };
  const extra = (['d', 't', 'hr', 'sb', 'cs', 'hbp', 'dp'] as const).flatMap((key) => {
    const who = team.order.filter((id) => team.stats[id]![key] > 0).map((id) => `${getPlayer(id).name}${team.stats[id]![key] > 1 ? ` ${team.stats[id]![key]}` : ''}`);
    return who.length ? [[{ d: 'Doubles', t: 'Triples', hr: 'Home runs', sb: 'Stolen bases', cs: 'Caught stealing', hbp: 'Hit by pitch', dp: 'Hit into double plays' }[key], who.join(', ')]] : [];
  });
  return (
    <section aria-label={`${team.name} box score`}>
      <h3 className="mb-2 flex items-center gap-3 text-2xl"><Badge name={team.name} size={34} />{team.name}</h3>
      <Table caption={`${team.name} batting`} head={['Batting', 'AB', 'R', 'H', 'RBI', 'BB', 'SO']} rows={team.order.map((id) => { const s = team.stats[id]!; return [getPlayer(id).name, s.ab, s.r, s.h, s.rbi, s.bb, s.so]; })} />
      <div className="h-3" />
      <Table caption={`${team.name} pitching`} head={['Pitching', 'IP', 'H', 'R', 'ER', 'BB', 'SO', 'P']} rows={team.pitchers.map((id) => { const s = team.stats[id]!; return [getPlayer(id).name + decision(id), formatInnings(s.outs), s.pHits, s.pRuns, s.pEarned, s.pWalks, s.pStrikeouts, s.pitches]; })} />
      {extra.length > 0 && <dl className="mt-3 space-y-0.5 text-base">{extra.map(([k, v]) => <div key={k}><dt className="inline text-dim">{k}: </dt><dd className="inline">{v}</dd></div>)}</dl>}
    </section>
  );
}
