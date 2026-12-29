import { useEffect, useRef, useState } from 'react';
import type { Screen } from './route';
import type { LogoMove, Stadium } from './stadium';

let stadium: Stadium | null = null;
/** Fires up the lights when something happens in the game. 1 is a big moment. */
export const nudge = (strength: number) => stadium?.cheer(strength);

// The front page puts its logo here, so the action behind it can hit it.
let logo: { el: HTMLElement; move: (move: LogoMove) => void } | null = null;
export function setHeroLogo(next: typeof logo) { logo = next; }

/**
 * An optional film clip for the front page: src/ui/hero/clip.mp4, made by scripts/make_hero.py, with the seconds
 * where something is hit in hits.json. Without one, the drawn stadium plays instead.
 */
const clips = import.meta.glob<string>('./hero/clip.mp4', { eager: true, query: '?url', import: 'default' });
const cues = import.meta.glob<number[]>('./hero/hits.json', { eager: true, import: 'default' });
const clip = Object.values(clips)[0];
export const hasClip = Boolean(clip);
const hits = Object.values(cues)[0] ?? [];

/** One scene sits behind the whole app. It plays on the front page and holds still, dimmed, behind the game. */
export function Backdrop({ screen }: { screen: Screen }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const home = screen === 'home';
  const now = useRef(home);
  const [rolling, setRolling] = useState(false);

  useEffect(() => {
    let gone = false;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    import('./stadium').then(({ Stadium }) => {
      if (gone || !canvas.current) return;
      stadium = new Stadium(canvas.current, { still, logo: () => logo?.el.getBoundingClientRect() ?? null, onLogo: (move) => logo?.move(move) });
      stadium.show(now.current);
    }).catch(() => { /* No WebGL. The page is complete without it. */ });
    return () => { gone = true; stadium?.dispose(); stadium = null; };
  }, []);
  useEffect(() => { now.current = home; stadium?.show(home); }, [home]);

  useEffect(() => {
    const el = video.current;
    if (!el || !home || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let [frame, before] = [0, 0];
    const watch = () => {
      frame = requestAnimationFrame(watch);
      const at = el.currentTime;
      if (hits.some((h) => before < h && at >= h && at - before < 0.5)) {
        stadium?.hit();
        el.animate([{ transform: 'scale(1.16) rotate(0.8deg)', filter: 'brightness(1.9) contrast(1.15)' }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(0.1, 0.9, 0.3, 1)' });
      }
      before = at;
    };
    el.play().then(() => { setRolling(true); stadium?.withClip(true); watch(); }).catch(() => { /* The drawn stadium stays. */ });
    return () => { cancelAnimationFrame(frame); el.pause(); setRolling(false); stadium?.withClip(false); };
  }, [home]);

  return (
    <div aria-hidden className={`backdrop ${home ? 'is-home' : ''}`}>
      {clip && <video ref={video} src={clip} muted loop playsInline preload="auto" className={rolling ? 'opacity-100' : 'opacity-0'} />}
      <canvas ref={canvas} />
      <div className="backdrop-shade" />
    </div>
  );
}
