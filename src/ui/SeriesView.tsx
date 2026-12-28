import { useState } from 'react';
import { homeTeam, seriesMvp, seriesTotals, seriesWinner, seriesWins, teamSide, type Series } from '../engine/series';
import { lineSummary } from '../engine/stats';
import { useGame } from '../store/game';
import { Badge } from './art';
import { Modal } from './bits';
import { BoxScore } from './BoxScore';
import { Leaders } from './Leaders';
import { MvpCard } from './LiveGame';
import { go } from './route';

export function SeriesScreen() {
  const { series, startSeries } = useGame();
  if (!series) return <div className="py-16 text-center"><h1 className="mb-4 text-3xl">No series under way</h1><button className="btn btn-gold" onClick={() => go('setup')}>Set one up</button></div>;
  return (
    <SeriesView series={series} kind="series" title="Best of seven">
      <button className="btn btn-gold" onClick={startSeries}>Run it back</button>
      <button className="btn btn-line" onClick={() => go('setup')}>Change teams</button>
    </SeriesView>
  );
}

export function SeriesView({ series, kind, title, children }: { series: Series; kind: 'series' | 'playoffs'; title: string; children: React.ReactNode }) {
  const advance = useGame((s) => s.advanceSeries);
  const [open, setOpen] = useState<number | null>(null);
  const wins = seriesWins(series);
  const winner = seriesWinner(series);
  const mvp = seriesMvp(series);
  const next = series.games.length + 1;
  const opened = open === null ? null : series.games[open]!;

  const status = winner !== null ? `The ${series.teams[winner].name} win it, ${wins[winner]}-${wins[winner === 0 ? 1 : 0]}`
    : wins[0] === wins[1] ? (next === 1 ? title : `All square at ${wins[0]}`)
    : `The ${series.teams[wins[0] > wins[1] ? 0 : 1].name} lead ${Math.max(...wins)}-${Math.min(...wins)}`;

  return (
    <div className="space-y-6">
      <h1 className="text-4xl" role="status">{status}</h1>
      <div className="grid grid-cols-2 gap-3">
        {([0, 1] as const).map((i) => (
          <div key={i} className={`rounded-md bg-panel p-3 ring-1 sm:p-4 ${winner === i ? 'ring-2 ring-gold' : 'ring-rail'}`}>
            <div className="flex items-center gap-2 sm:gap-3"><Badge name={series.teams[i].name} size={42} /><span className="num min-w-0 truncate text-2xl">{series.teams[i].name}</span></div>
            <div className="mt-3 flex gap-1.5" role="img" aria-label={`${wins[i]} ${wins[i] === 1 ? 'win' : 'wins'}`}>{[0, 1, 2, 3].map((n) => <span key={n} className={`h-3 flex-1 rounded-[2px] ${n < wins[i] ? 'bg-gold' : 'bg-plate'}`} />)}</div>
          </div>
        ))}
      </div>

      {winner === null ? (
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-gold" onClick={() => advance(kind, 'watch')}>Watch game {next}</button>
          <button className="btn btn-line" onClick={() => advance(kind, 'sim')}>Sim game {next}</button>
          <button className="btn btn-line" onClick={() => advance(kind, 'rest')}>Sim the rest</button>
        </div>
      ) : (
        <>
          {mvp && <MvpCard title="Series MVP" playerId={mvp.playerId} detail={lineSummary(mvp.line)} />}
          <div className="flex flex-wrap gap-2">{children}</div>
        </>
      )}

      <section aria-label="Games">
        <h2 className="mb-2 text-2xl">Games</h2>
        <ol className="divide-y divide-rail overflow-hidden rounded-md bg-plate/60">
          {Array.from({ length: winner === null ? series.length : series.games.length }, (_, i) => {
            const game = series.games[i];
            const host = homeTeam(i, series.length);
            const guest = host === 0 ? 1 : 0;
            if (!game) return <li key={i} className="flex min-h-13 items-center gap-3 px-3 text-dim"><span className="num w-6 text-xl">{i + 1}</span><span className="truncate">{series.teams[guest].name} at {series.teams[host].name}, {series.teams[host].stadium}</span></li>;
            const r = game.result;
            return (
              <li key={i}>
                <button className="flex min-h-13 w-full items-center gap-3 px-3 py-2 text-left hover:bg-chalk/5" onClick={() => setOpen(i)}>
                  <span className="num w-6 text-xl text-dim">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-lg">
                    {(['away', 'home'] as const).map((side, n) => <span key={side} className={r.winner === side ? 'font-semibold' : 'text-dim'}>{n === 1 && ', '}{r[side].name} <span className="num text-xl">{r[side].runs}</span></span>)}
                    {r.innings > 9 && <span className="text-dim"> in {r.innings}</span>}
                  </span>
                  <span className="text-base text-gold underline underline-offset-4">Box score</span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      {series.games.length > 0 && (
        <section aria-label="Series leaders"><h2 className="mb-2 text-2xl">Series leaders</h2><Leaders entries={seriesTotals(series)} games={series.games.length} teamName={(i) => series.teams[i]!.name} /></section>
      )}
      {opened && <Modal wide title={`Game ${open! + 1}: ${opened.result[teamSide(opened, 0)].name} ${opened.result[teamSide(opened, 0)].runs}, ${opened.result[teamSide(opened, 1)].name} ${opened.result[teamSide(opened, 1)].runs}`} onClose={() => setOpen(null)}><div className="overflow-y-auto p-4"><BoxScore result={opened.result} /></div></Modal>}
    </div>
  );
}
