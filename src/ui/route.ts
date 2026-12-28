import { useSyncExternalStore } from 'react';

export const SCREENS = ['home', 'setup', 'game', 'series', 'season', 'derby', 'lab'] as const;
export type Screen = (typeof SCREENS)[number];

const read = (): Screen => {
  const name = location.hash.slice(1) as Screen;
  return SCREENS.includes(name) ? name : 'home';
};
const subscribe = (listener: () => void) => {
  addEventListener('hashchange', listener);
  return () => removeEventListener('hashchange', listener);
};

/** Screens live in the address bar, so the phone's back button works. */
export const useScreen = () => useSyncExternalStore(subscribe, read);
export const go = (screen: Screen) => { location.hash = screen; };
