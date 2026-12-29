import { useEffect, useMemo, useState } from 'react';
import { players } from '../engine/data/players';
import { simulateGame } from '../engine/game';
import { createRng } from '../engine/rng';
import { isRegularSeasonOver, USER_TEAM } from '../engine/season';
import { seriesWinner, seriesWins } from '../engine/series';
import { emptyTeam, fillTeam, PRESETS } from '../engine/teams';
import { useGame, type Mode } from '../store/game';
import { go } from './route';
import { boardAt, Scoreboard } from './Scoreboard';

export function Home() {
  const { setMode, series, season, playoffs } = useGame();
  const start = (mode: Mode) => { setMode(mode); go('setup'); };
  const wins = series && seriesWins(series);
  const openSeries = series && seriesWinner(series) === null;
  const openSeason = season && !(playoffs && seriesWinner(playoffs.series) !== null);
  return (
    <div>
      <section className="flex min-h-[62svh] flex-col justify-end pb-8 sm:min-h-[64svh] sm:justify-center">
        <h1 className="max-w-[11ch] text-[clamp(2.9rem,10.5vw,6.2rem)] [text-shadow:0_2px_28px_rgb(8_15_32/0.75)]">Every era. One field.</h1>
        <p className="mt-5 max-w-[34ch] text-lg text-dim sm:text-xl">Play out games between {players.length} players from 1890 to today, built on what they really did.</p>
        <div className="mt-7 flex flex-wrap gap-2.5">
          <button className="btn btn-main px-7 text-lg" onClick={() => start('game')}>Play a game</button>
          {openSeason && <button className="btn btn-line" onClick={() => go('season')}>Back to your season, {season.records[USER_TEAM]!.w}-{season.records[USER_TEAM]!.l}{isRegularSeasonOver(season) ? '' : `, day ${season.day}`}</button>}
          {openSeries && wins && <button className="btn btn-line" onClick={() => go('series')}>Back to your series, {wins[0]}-{wins[1]}</button>}
        </div>
      </section>

      <Exhibition />

      <nav aria-label="Ways to play" className="mt-4">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {([
            ['Best of seven', 'Two teams, two ballparks, first to four wins.', () => start('series')],
            ['Season', 'Take one club through 90 games and a championship.', () => start('season')],
            ['Home run derby', 'Two sluggers head to head, or a bracket of up to ten.', () => go('derby')],
            ['The lab', 'Matchup odds, players in other eras, and how the engine compares with history.', () => go('lab')],
          ] as const).map(([title, text, action]) => (
            <li key={title}><button className="glass flex h-full w-full flex-col justify-between gap-6 rounded-2xl p-5 text-left transition-colors hover:bg-[#1b2b52]" onClick={action}><span className="text-2xl leading-none font-extrabold tracking-tight">{title}</span><span className="text-dim">{text}</span></button></li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

/** A real game between the best of two eras, running on the front-page scoreboard. */
function Exhibition() {
  const game = useMemo(() => {
    const rng = createRng(7);
    const [a, b] = [PRESETS[0]!, PRESETS[3]!].map((p) => fillTeam(emptyTeam(p.label, "Sportsman's Park"), { rng, style: 'best', eras: p.eras })) as [ReturnType<typeof emptyTeam>, ReturnType<typeof emptyTeam>];
    return simulateGame(a, b, { seed: 41 });
  }, []);
  const stops = useMemo(() => game.events.flatMap((e, i) => (e.kind === 'inning' ? [i] : [])).slice(1).concat(game.events.length), [game]);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [half, setHalf] = useState(still ? stops.length - 1 : 0);
  useEffect(() => {
    if (half >= stops.length - 1) return;
    const timer = setTimeout(() => setHalf(half + 1), 420);
    return () => clearTimeout(timer);
  }, [half, stops]);
  return <Scoreboard {...boardAt(game.events, stops[half]!, { away: game.away.name, home: game.home.name })} />;
}
