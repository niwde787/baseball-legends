import { useEffect, useMemo, useState } from 'react';
import { simulateGame } from '../engine/game';
import { createRng } from '../engine/rng';
import { isRegularSeasonOver, USER_TEAM } from '../engine/season';
import { seriesWinner, seriesWins } from '../engine/series';
import { emptyTeam, fillTeam, PRESETS } from '../engine/teams';
import { useGame, type Mode } from '../store/game';
import logo from './logo.webp';
import { go } from './route';
import { boardAt, Scoreboard } from './Scoreboard';

export function Home() {
  const { setMode, series, season, playoffs } = useGame();
  const start = (mode: Mode) => { setMode(mode); go('setup'); };
  const wins = series && seriesWins(series);
  const openSeries = series && seriesWinner(series) === null;
  const openSeason = season && !(playoffs && seriesWinner(playoffs.series) !== null);
  return (
    <div className="space-y-8">
      <section className="grid items-center gap-5 md:grid-cols-[auto_1fr] md:gap-10">
        <img src={logo} alt="Baseball Legends" width="560" height="640" className="mx-auto h-52 w-auto md:h-80" />
        <div className="space-y-4">
          <h1 className="text-center text-4xl sm:text-5xl md:text-left">Put any two teams from any era on the same field</h1>
          <Exhibition />
        </div>
      </section>

      {(openSeries || openSeason) && (
        <section aria-label="Pick up where you left off" className="grid gap-2 sm:grid-cols-2">
          {openSeason && <button className="btn btn-gold justify-between! py-3 text-left text-lg" onClick={() => go('season')}><span>Back to your season</span><span className="num">{season.records[USER_TEAM]!.w}-{season.records[USER_TEAM]!.l}{isRegularSeasonOver(season) ? '' : `, day ${season.day}`}</span></button>}
          {openSeries && wins && <button className="btn btn-gold justify-between! py-3 text-left text-lg" onClick={() => go('series')}><span>Back to your series</span><span className="num">{wins[0]}-{wins[1]}</span></button>}
        </section>
      )}

      <nav aria-label="Ways to play">
        <ul className="divide-y divide-rail border-y border-rail">
          {([
            ['Single game', 'Pick two teams and watch it play by play', () => start('game')],
            ['Best of seven', 'Two teams, two ballparks, first to four', () => start('series')],
            ['Season', 'Take one club through 90 games and a championship', () => start('season')],
            ['Home run derby', 'Eight sluggers, one bracket', () => go('derby')],
            ['The lab', 'Series odds, players across eras, and a realism check', () => go('lab')],
          ] as const).map(([title, text, action]) => (
            <li key={title}><button className="group w-full py-3.5 text-left sm:flex sm:items-baseline sm:gap-6" onClick={action}><span className="num block text-3xl group-hover:text-gold sm:w-64">{title}</span><span className="text-lg text-dim">{text}</span></button></li>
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
