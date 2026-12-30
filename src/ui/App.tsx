import { useEffect, useState } from 'react';
import { myEmail, sendEmail } from '../net/email';
import { hasRooms } from '../net/line';
import { Backdrop } from './Backdrop';
import { DerbyScreen } from './DerbyScreen';
import { Home } from './Home';
import { HowScreen } from './HowScreen';
import { LabScreen } from './LabScreen';
import { LiveGame } from './LiveGame';
import logo from './logo.webp';
import { go, useChair, useScreen, useStep, type Screen } from './route';
import { SeasonScreen } from './SeasonScreen';
import { SeriesScreen } from './SeriesView';
import { Setup } from './Setup';
import { RecordsScreen } from './RecordsScreen';
import { RoomScreen } from './RoomScreen';
import { sound } from './sound/player';
import { needsWelcome, Welcome } from './Welcome';
import { useGame } from '../store/game';

const SCREEN: Record<Screen, () => React.ReactNode> = { home: Home, setup: Setup, game: LiveGame, series: SeriesScreen, season: SeasonScreen, derby: DerbyScreen, lab: LabScreen, room: RoomScreen, records: RecordsScreen, how: HowScreen };

export function App() {
  const screen = useScreen();
  const step = useStep();
  const chair = useChair();
  const soundOn = useGame((s) => s.sound);
  // Whatever address was opened, a friend's link included, is still there afterward.
  const [welcome, setWelcome] = useState(() => hasRooms && needsWelcome());
  const View = SCREEN[screen];
  useEffect(() => { scrollTo(0, 0); }, [screen, step, chair, welcome]);
  useEffect(() => { if (hasRooms) void sendEmail(); }, []);
  useEffect(() => sound.listen(), []);
  useEffect(() => { sound.setOn(soundOn); }, [soundOn]);
  return (
    <>
      <Backdrop screen={welcome ? 'home' : screen} />
      <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 sm:px-6">
        {screen !== 'home' && !welcome && (
          <header className="py-3">
            <button className="flex min-h-11 items-center gap-3 rounded-lg" onClick={() => go('home')}><img src={logo} alt="" className="h-10 w-auto" /><span className="num text-lg">Baseball Legends</span></button>
          </header>
        )}
        <main className="flex-1 pt-2 pb-10 sm:pt-6">{welcome ? <Welcome onDone={() => setWelcome(false)} /> : <View />}</main>
        <footer className={`flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-rail pt-3 text-sm text-dim ${screen === 'setup' ? 'pb-(--dock-room)' : 'pb-5'}`}>
          <p className="num">Version {__VERSION__}</p>
          {screen !== 'how' && !welcome && <button className="min-h-11 underline underline-offset-4" onClick={() => go('how')}>How the engine works</button>}
          {hasRooms && !welcome && screen !== 'records' && <button className="min-h-11 max-w-full truncate underline underline-offset-4" onClick={() => go('records')}>{myEmail()}</button>}
          <p className="basis-full">
            Player and league statistics from the <a className="underline underline-offset-4" href="https://sabr.org/lahman-database/">Lahman Baseball Database</a>, 1871 to 2025, used under <a className="underline underline-offset-4" href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.
          </p>
        </footer>
      </div>
    </>
  );
}
