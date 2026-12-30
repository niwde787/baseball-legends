import { useSyncExternalStore } from 'react';

export const SCREENS = ['home', 'setup', 'game', 'series', 'season', 'derby', 'lab', 'room', 'records', 'how'] as const;
export type Screen = (typeof SCREENS)[number];

const read = (): Screen => {
  const name = location.hash.slice(1).split('/')[0] as Screen;
  return SCREENS.includes(name) ? name : 'home';
};
const subscribe = (listener: () => void) => {
  addEventListener('hashchange', listener);
  return () => removeEventListener('hashchange', listener);
};

/** Screens live in the address bar, so the phone's back button works. */
export const useScreen = () => useSyncExternalStore(subscribe, read);
export const go = (screen: Screen) => { location.hash = screen; };
/** The lab can open straight to its history check: #lab/check */
export const goCheck = () => { location.hash = 'lab/check'; };
export const wantsCheck = () => location.hash === '#lab/check';

/** A room's code is in its address, so sending the link is all it takes to invite someone: #room/K7XQ4 */
const readRoom = () => (read() === 'room' ? location.hash.split('/')[1] ?? '' : '');
export const useRoomCode = () => useSyncExternalStore(subscribe, readRoom);
export const goRoom = (code: string) => { location.hash = code ? `room/${code}` : 'room'; };

/** Building a team is five short screens, each with its own address: #setup/bullpen, and so on. */
export const STEPS = ['lineup', 'order', 'rotation', 'bullpen', 'ballpark'] as const;
export type Step = (typeof STEPS)[number];
const readStep = (): Step => STEPS.find((s) => s === location.hash.split('/')[1]) ?? 'lineup';
export const useStep = () => useSyncExternalStore(subscribe, readStep);
export const goStep = (step: Step) => { location.hash = `setup/${step}`; };
