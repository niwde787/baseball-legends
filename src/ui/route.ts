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

/**
 * Setup goes one team at a time: four screens for yours, the same four for the opponent, then the field. Each has its own
 * address: #setup/bullpen, #setup/opponent/bullpen, #setup/ballpark.
 */
export const STEPS = ['lineup', 'order', 'rotation', 'bullpen', 'ballpark'] as const;
export const TEAM_STEPS = STEPS.slice(0, 4);
export type Step = (typeof STEPS)[number];
export type Chair = 0 | 1;
const readChair = (): Chair => (location.hash.split('/')[1] === 'opponent' ? 1 : 0);
const readStep = (): Step => STEPS.find((s) => s === location.hash.split('/')[1 + readChair()]) ?? 'lineup';
export const useStep = () => useSyncExternalStore(subscribe, readStep);
export const useChair = () => useSyncExternalStore(subscribe, readChair);
export const goStep = (step: Step, chair: Chair = 0) => { location.hash = `setup/${chair === 1 && step !== 'ballpark' ? 'opponent/' : ''}${step}`; };
