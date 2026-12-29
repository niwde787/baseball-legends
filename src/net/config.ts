import type { FirebaseOptions } from 'firebase/app';

/**
 * Where online rooms live: the web app config from the Firebase console, which is safe to publish. What keeps rooms
 * private is `database.rules.json`. While this is null, the game runs without rooms and never mentions them.
 */
export const firebaseConfig: FirebaseOptions | null = null;
