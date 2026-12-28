import { useEffect } from 'react';
import { DerbyScreen } from './DerbyScreen';
import { Home } from './Home';
import { LabScreen } from './LabScreen';
import { LiveGame } from './LiveGame';
import logo from './logo.webp';
import { go, useScreen, type Screen } from './route';
import { SeasonScreen } from './SeasonScreen';
import { SeriesScreen } from './SeriesView';
import { Setup } from './Setup';

const SCREEN: Record<Screen, () => React.ReactNode> = { home: Home, setup: Setup, game: LiveGame, series: SeriesScreen, season: SeasonScreen, derby: DerbyScreen, lab: LabScreen };

export function App() {
  const screen = useScreen();
  const View = SCREEN[screen];
  useEffect(() => { scrollTo(0, 0); }, [screen]);
  return (
    <>
      {screen !== 'home' && (
        <header className="border-b border-rail">
          <div className="mx-auto flex max-w-6xl items-center px-4 py-1.5">
            <button className="btn gap-2.5 px-0" onClick={() => go('home')}><img src={logo} alt="" className="h-11 w-auto" /><span className="num text-xl">All games</span></button>
          </div>
        </header>
      )}
      <main className="mx-auto max-w-6xl px-4 py-5 sm:py-8"><View /></main>
    </>
  );
}
