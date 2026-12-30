import { useEffect, useRef } from 'react';
import { players } from '../engine/data/players';
import { isRegularSeasonOver, USER_TEAM } from '../engine/season';
import { seriesWinner, seriesWins } from '../engine/series';
import { hasRooms } from '../net/line';
import { savedRoom } from '../net/rooms';
import { useGame, type Mode } from '../store/game';
import { hasClip, setHeroLogo } from './Backdrop';
import logo from './logo.webp';
import { go, goRoom } from './route';
import type { LogoMove } from './stadium';

export function Home() {
  const { setMode, series, season, playoffs } = useGame();
  const start = (mode: Mode) => { setMode(mode); go('setup'); };
  const wins = series && seriesWins(series);
  const openSeries = series && seriesWinner(series) === null;
  const openSeason = season && !(playoffs && seriesWinner(playoffs.series) !== null);
  return (
    <div>
      <section className={`grid min-h-[calc(100svh-7.5rem)] grid-cols-1 content-center items-center gap-x-10 gap-y-5 pb-8 ${hasClip ? '' : 'lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]'}`}>
        <HeroLogo />
        <div className={`relative z-10 ${hasClip ? '' : 'lg:order-first'}`}>
          <h1 className="text-[clamp(2.7rem,11.5vw,6.4rem)] leading-[0.95] [filter:drop-shadow(0_2px_14px_rgb(8_15_32/0.8))]"><span className="hero-line [--wait:0.95s]">Every era.</span> <span className="hero-line [--wait:1.07s]">One field.</span></h1>
          <p className="hero-rise mt-4 max-w-[34ch] text-lg text-[#c9d6ef] [text-shadow:0_1px_14px_rgb(8_15_32/0.95)] sm:text-xl">Play out games between {players.length} players from 1890 to today, built on what they really did.</p>
          <div className="hero-rise mt-6 flex flex-wrap gap-2.5">
            <button className="btn btn-main px-7 text-lg max-sm:w-full" onClick={() => start('game')}>Play a game</button>
            {hasRooms && savedRoom() && <button className="btn btn-line backdrop-blur-md" onClick={() => goRoom(savedRoom())}>Back to your friend’s game</button>}
            {openSeason && <button className="btn btn-line backdrop-blur-md" onClick={() => go('season')}>Back to your season, {season.records[USER_TEAM]!.w}-{season.records[USER_TEAM]!.l}{isRegularSeasonOver(season) ? '' : `, day ${season.day}`}</button>}
            {openSeries && wins && <button className="btn btn-line backdrop-blur-md" onClick={() => go('series')}>Back to your series, {wins[0]}-{wins[1]}</button>}
          </div>
        </div>
      </section>

      <nav aria-label="Ways to play" className="mt-4">
        <ul className={`grid gap-3 sm:grid-cols-2 ${hasRooms ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
          {([
            ...(hasRooms ? [['Play a friend', 'Share a code, draft against each other, and watch the game together.', () => go('room')] as const] : []),
            ['Best of seven', 'Two teams, two ballparks, first to four wins.', () => start('series')],
            ['Season', 'Take one club through 90 games and a championship.', () => start('season')],
            ['Home run derby', 'Two sluggers head to head, or a bracket of up to ten.', () => go('derby')],
            ['The lab', 'Matchup odds, players in other eras, and how the engine compares with history.', () => go('lab')],
          ] as const).map(([title, text, action]) => (
            <li key={title}><button className="glass flex h-full w-full flex-col justify-between gap-6 rounded-2xl p-5 text-left transition-colors hover:bg-[#1b2b52]" onClick={action}><span className="text-2xl leading-none font-extrabold tracking-tight">{title}</span><span className="text-dim">{text}</span></button></li>
          ))}
        </ul>
        <button className="glass mt-3 flex w-full flex-wrap items-baseline justify-between gap-x-6 gap-y-1 rounded-2xl p-5 text-left transition-colors hover:bg-[#1b2b52]" onClick={() => go('how')}><span className="text-2xl leading-none font-extrabold tracking-tight">How the engine works</span><span className="text-dim">Pick a hitter and a pitcher, and see the math behind every chance.</span></button>
      </nav>
    </div>
  );
}

const SLAM: Keyframe[] = [
  { transform: 'scale(1.75) rotate(-9deg)', filter: 'brightness(4) saturate(0.2)', opacity: 1, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
  { transform: 'scale(0.88) rotate(3deg)', filter: 'brightness(1.8)', offset: 0.28, easing: 'ease-out' },
  { transform: 'scale(1.06) rotate(-1.4deg)', filter: 'brightness(1.15)', offset: 0.55, easing: 'ease-in-out' },
  { transform: 'scale(0.985) rotate(0.5deg)', filter: 'none', offset: 0.78 },
  { transform: 'none', filter: 'none', opacity: 1 },
];
const LAUNCH: Keyframe[] = [
  { transform: 'none', filter: 'none', easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)' },
  { transform: 'scale(0.9) rotate(7deg) translateY(3%)', filter: 'brightness(1.9)', offset: 0.14, easing: 'ease-out' },
  { transform: 'scale(1.05) rotate(-3deg)', filter: 'brightness(1.1)', offset: 0.45, easing: 'ease-in-out' },
  { transform: 'none', filter: 'none' },
];

/** The logo takes part in the show behind it: pitches hit it, and home runs leave from it. */
export function HeroLogo({ small = false }: { small?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current!;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let landed = false;
    const move = (kind: LogoMove) => {
      landed = true;
      el.style.opacity = '1';
      if (calm) return;
      el.animate(kind === 'slam' ? SLAM : LAUNCH, { duration: kind === 'slam' ? 720 : 560 });
      const shine = el.querySelector('.logo-shine');
      shine?.animate([{ backgroundPosition: '130% 0' }, { backgroundPosition: '-60% 0' }], { duration: 900, delay: kind === 'slam' ? 380 : 200, easing: 'ease-in-out' });
    };
    setHeroLogo({ el, move });
    // If the stadium never loads, the logo still makes its entrance.
    const late = setTimeout(() => { if (!landed) move('slam'); }, calm ? 0 : 1500);
    return () => { clearTimeout(late); setHeroLogo(null); };
  }, []);
  return (
    <div ref={box} style={{ opacity: 0 }} className={`relative aspect-[490/560] will-change-transform ${small ? 'mx-auto h-[min(24svh,13rem)]' : hasClip ? 'h-[min(24svh,13rem)] max-lg:mx-auto max-lg:mb-[17svh] lg:h-[min(42svh,21rem)]' : 'mx-auto h-[min(38svh,19rem)] lg:h-[min(64svh,31rem)]'}`}>
      <img src={logo} alt="Baseball Legends" className="size-full object-contain drop-shadow-[0_18px_40px_rgb(0_0_0/0.65)]" />
      <span aria-hidden className="logo-shine" style={{ maskImage: `url(${logo})`, WebkitMaskImage: `url(${logo})` }} />
    </div>
  );
}
