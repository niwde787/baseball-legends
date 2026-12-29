import { useEffect } from 'react';
import { Backdrop } from './Backdrop';
import { DerbyScreen } from './DerbyScreen';
import { Home } from './Home';
import { LabScreen } from './LabScreen';
import { LiveGame } from './LiveGame';
import logo from './logo.webp';
import { go, useScreen, useStep, type Screen } from './route';
import { SeasonScreen } from './SeasonScreen';
import { SeriesScreen } from './SeriesView';
import { Setup } from './Setup';
import { RecordsScreen } from './RecordsScreen';
import { RoomScreen } from './RoomScreen';
import { sound } from './sound/player';
import { useGame } from '../store/game';

const SCREEN: Record<Screen, () => React.ReactNode> = { home: Home, setup: Setup, game: LiveGame, series: SeriesScreen, season: SeasonScreen, derby: DerbyScreen, lab: LabScreen, room: RoomScreen, records: RecordsScreen };

export function App() {
  const screen = useScreen();
  const step = useStep();
  const soundOn = useGame((s) => s.sound);
  const View = SCREEN[screen];
  useEffect(() => { scrollTo(0, 0); }, [screen, step]);
  useEffect(() => sound.listen(), []);
  useEffect(() => { sound.setOn(soundOn); }, [soundOn]);
  return (
    <>
      <Backdrop screen={screen} />
      <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 sm:px-6">
        {screen !== 'home' && (
          <header className="py-3">
            <button className="flex min-h-11 items-center gap-3 rounded-lg" onClick={() => go('home')}><img src={logo} alt="" className="h-10 w-auto" /><span className="num text-lg">Baseball Legends</span></button>
          </header>
        )}
        <main className="flex-1 pt-2 pb-10 sm:pt-6"><View /></main>
        {screen !== 'setup' && (
          <footer className="border-t border-rail py-5 text-sm text-dim">
            Player and league statistics from the <a className="underline underline-offset-4" href="https://sabr.org/lahman-database/">Lahman Baseball Database</a>, 1871 to 2025, used under <a className="underline underline-offset-4" href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.
          </footer>
        )}
      </div>
    </>
  );
}
