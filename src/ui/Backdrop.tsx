import { useEffect, useRef } from 'react';
import type { Screen } from './route';
import type { Ball } from './ball';

let ball: Ball | null = null;
/** Gives the ball a nudge when something happens in the game. 1 is a big moment. */
export const nudge = (strength: number) => ball?.nudge(strength);

/** One three.js scene sits behind the whole app and glides to a new spot on each screen. The game itself stays text. */
export function Backdrop({ screen }: { screen: Screen }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const first = useRef(screen);
  useEffect(() => {
    let gone = false;
    import('./ball').then(({ Ball }) => {
      if (gone || !canvas.current) return;
      ball = new Ball(canvas.current, matchMedia('(prefers-reduced-motion: reduce)').matches);
      ball.goTo(first.current, true);
    }).catch(() => { /* No WebGL. The page is complete without it. */ });
    return () => { gone = true; ball?.dispose(); ball = null; };
  }, []);
  useEffect(() => { first.current = screen; ball?.goTo(screen); }, [screen]);
  return <canvas ref={canvas} aria-hidden className="pointer-events-none fixed inset-0 -z-10 size-full" />;
}
