import { useState } from 'react';
import { getPlayer } from '../engine/data/players';
import { awards, DIVISIONS, isRegularSeasonOver, SEASON_DAYS, seasonTotals, standings, USER_TEAM, userFixture, type Season, type Totals } from '../engine/season';
import { seriesWinner } from '../engine/series';
import { average, earnedRunAverage, formatEra, formatInnings, formatRate, ops, whip } from '../engine/stats';
import { useGame } from '../store/game';
import { Badge, Portrait } from './art';
import { Modal, Tabs } from './bits';
import { Table } from './BoxScore';
import { Leaders } from './Leaders';
import { go } from './route';
import { SeriesView } from './SeriesView';

type Tab = 'standings' | 'leaders' | 'team' | 'schedule';

export function SeasonScreen() {
  const { season, playoffs, watchDay, simDays, startPlayoffs, quitSeason, setMode } = useGame();
  const [tab, setTab] = useState<Tab>('standings');
  const [quitting, setQuitting] = useState(false);
  if (!season) return <div className="py-16 text-center"><h1 className="mb-4 text-3xl">No season under way</h1><button className="btn btn-gold" onClick={() => { setMode('season'); go('setup'); }}>Build a club</button></div>;

  const over = isRegularSeasonOver(season);
  const fixture = userFixture(season);
  const me = season.records[USER_TEAM]!;
  const rival = fixture && season.teams[fixture.away === USER_TEAM ? fixture.home : fixture.away]!;
  const place = standings(season, 'Legends').indexOf(USER_TEAM) + 1;

  return (
    <div className="space-y-6">
      {playoffs ? (
        <SeriesView series={playoffs.series} kind="playoffs" title="The championship">
          <button className="btn btn-gold" onClick={() => { setMode('season'); quitSeason(); go('setup'); }}>Start a new season</button>
        </SeriesView>
      ) : (
        <>
          <div className="flex items-center gap-4">
            <Badge name={season.teams[USER_TEAM]!.name} size={64} />
            <div>
              <h1 className="text-4xl">{season.teams[USER_TEAM]!.name} <span className="whitespace-nowrap">{me.w}-{me.l}</span></h1>
              <p className="text-dim">{over ? 'Regular season complete' : `Day ${season.day} of ${SEASON_DAYS}`}{season.day > 1 && `, ${['first', 'second', 'third', 'fourth', 'last'][place - 1]} in the Legends division`}</p>
            </div>
          </div>
          {over ? (
            <div className="flex flex-wrap gap-2"><button className="btn btn-gold text-lg" onClick={startPlayoffs}>Go to the championship</button></div>
          ) : (
            <div className="rounded-md bg-panel p-4 ring-1 ring-rail">
              <p className="mb-3 text-xl">Next: <strong>{fixture!.home === USER_TEAM ? 'home to' : 'away at'} the {rival!.name}</strong></p>
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-gold" onClick={watchDay}>Watch the game</button>
                <button className="btn btn-line" onClick={() => simDays(1)}>Sim one day</button>
                <button className="btn btn-line" onClick={() => simDays(10)}>Sim ten</button>
                <button className="btn btn-line" onClick={() => simDays(SEASON_DAYS)}>Sim to the end</button>
              </div>
            </div>
          )}
          {over && <Awards season={season} />}
        </>
      )}

      <section aria-label="Season details" className="space-y-4">
        <Tabs label="Season details" value={tab} onChange={setTab} tabs={[{ id: 'standings', label: 'Standings' }, { id: 'leaders', label: 'Leaders' }, { id: 'team', label: 'My team' }, { id: 'schedule', label: 'Schedule' }]} />
        {tab === 'standings' && <Standings season={season} />}
        {tab === 'leaders' && (season.day > 1 ? <Leaders entries={seasonTotals(season)} games={season.day - 1} teamName={(i) => season.teams[i]!.name} mine={USER_TEAM} /> : <p className="text-dim">Leaders show up after the first day.</p>)}
        {tab === 'team' && <MyTeam season={season} />}
        {tab === 'schedule' && <Schedule season={season} />}
      </section>
      {!(playoffs && seriesWinner(playoffs.series) !== null) && <button className="btn text-dim underline underline-offset-4" onClick={() => setQuitting(true)}>End this season</button>}
      {quitting && (
        <Modal title="End this season?" onClose={() => setQuitting(false)}>
          <div className="space-y-4 p-4"><p>Your {me.w}-{me.l} record and all the stats will be deleted. Your roster stays.</p><div className="flex gap-2"><button className="btn btn-gold" onClick={quitSeason}>End season</button><button className="btn btn-line" onClick={() => setQuitting(false)}>Keep playing</button></div></div>
        </Modal>
      )}
    </div>
  );
}

function Standings({ season }: { season: Season }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {DIVISIONS.map((division) => {
        const order = standings(season, division);
        const top = season.records[order[0]!]!;
        return (
          <section key={division} aria-label={`${division} division`}>
            <h3 className="mb-2 text-xl">{division} division</h3>
            <Table caption={`${division} division standings`} head={['Team', 'W', 'L', 'Pct', 'GB', 'Diff']} highlight={(r) => order[r] === USER_TEAM}
              rows={order.map((i) => {
                const r = season.records[i]!;
                const back = (top.w - r.w + r.l - top.l) / 2;
                const diff = r.scored - r.allowed;
                return [season.teams[i]!.name, r.w, r.l, r.w + r.l ? formatRate(r.w / (r.w + r.l)) : '-', back === 0 ? '-' : back, diff > 0 ? `+${diff}` : diff];
              })} />
          </section>
        );
      })}
    </div>
  );
}

function Awards({ season }: { season: Season }) {
  const detail = (t: Totals, kind: 'hitters' | 'pitchers') => kind === 'hitters'
    ? `${formatRate(average(t.line))}, ${t.line.hr} HR, ${t.line.rbi} RBI` : `${t.line.w}-${t.line.l}, ${formatEra(earnedRunAverage(t.line))} ERA, ${t.line.pStrikeouts} K`;
  return (
    <section aria-label="Awards">
      <h2 className="mb-2 text-2xl">Awards</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {DIVISIONS.flatMap((division) => { const a = awards(season, division); return (['hitters', 'pitchers'] as const).map((kind) => {
          const [first, ...others] = a[kind];
          return (
            <div key={division + kind} className="stock rounded-sm p-3">
              <h3 className="text-lg text-ink-dim">{division} {kind === 'hitters' ? 'MVP' : 'pitcher of the year'}</h3>
              {first && <div className="mt-1 flex items-center gap-3"><Portrait player={getPlayer(first.playerId)} size={60} /><div><p className="num text-2xl leading-tight">{getPlayer(first.playerId).name}</p><p>{season.teams[first.team]!.name}. {detail(first, kind)}</p></div></div>}
              {others.map((t, i) => <p key={t.playerId} className="mt-1 border-t border-ink/15 pt-1 text-base">{i + 2}. {getPlayer(t.playerId).name}, {season.teams[t.team]!.name}</p>)}
            </div>
          );
        }); })}
      </div>
    </section>
  );
}

function MyTeam({ season }: { season: Season }) {
  const mine = seasonTotals(season).filter((t) => t.team === USER_TEAM);
  if (!mine.length) return <p className="text-dim">Your numbers show up after the first day.</p>;
  const bats = mine.filter((t) => t.line.pa > 0).sort((a, b) => ops(b.line) - ops(a.line));
  const arms = mine.filter((t) => t.line.outs > 0).sort((a, b) => b.line.outs - a.line.outs);
  return (
    <div className="space-y-4">
      <Table caption="Batting" head={['Batting', 'AVG', 'HR', 'RBI', 'R', '2B', '3B', 'BB', 'SO', 'OPS']} rows={bats.map(({ playerId, line: s }) => [getPlayer(playerId).name, formatRate(average(s)), s.hr, s.rbi, s.r, s.d, s.t, s.bb, s.so, formatRate(ops(s))])} />
      <Table caption="Pitching" head={['Pitching', 'W-L', 'ERA', 'IP', 'SO', 'WHIP', 'SV']} rows={arms.map(({ playerId, line: s }) => [getPlayer(playerId).name, `${s.w}-${s.l}`, formatEra(earnedRunAverage(s)), formatInnings(s.outs), s.pStrikeouts, formatEra(whip(s)), s.sv])} />
    </div>
  );
}

function Schedule({ season }: { season: Season }) {
  const mine = season.fixtures.filter((f) => f.away === USER_TEAM || f.home === USER_TEAM);
  return (
    <ol className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
      {mine.map((f) => {
        const home = f.home === USER_TEAM;
        const [us, them] = f.score ? (home ? [f.score[1], f.score[0]] : f.score) : [];
        return (
          <li key={f.day} className={`flex gap-3 border-b border-rail py-1.5 ${f.score ? '' : 'text-dim'}`}>
            <span className="num w-7">{f.day}</span><span className="flex-1 truncate">{home ? '' : 'at '}{season.teams[home ? f.away : f.home]!.name}</span>
            {us !== undefined && them !== undefined && <span className={us > them ? 'font-semibold text-gold' : ''}>{us > them ? 'Won' : 'Lost'} {us}-{them}</span>}
          </li>
        );
      })}
    </ol>
  );
}
