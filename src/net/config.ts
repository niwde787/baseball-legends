import type { FirebaseOptions } from 'firebase/app';

/**
 * Where online rooms live: the web app config from the Firebase console, which is safe to publish. What keeps rooms
 * private is `database.rules.json`. If this is null, the game runs without rooms and never mentions them.
 */
export const firebaseConfig: FirebaseOptions | null = {
  apiKey: 'AIzaSyCcMfSv5-m1lStxGFP_u5MtYvQmaw51op8',
  authDomain: 'baseball-legends-69fbb.firebaseapp.com',
  databaseURL: 'https://baseball-legends-69fbb-default-rtdb.firebaseio.com',
  projectId: 'baseball-legends-69fbb',
  appId: '1:430654720398:web:04939b913b705992fc7cdf',
};

/** Email/Password also has to be on in the Firebase console, under Authentication, Sign-in method. */
export const emailSignIn = true;
/** Google also has to be on in the Firebase console, under Authentication, Sign-in method. */
export const googleSignIn = true;
