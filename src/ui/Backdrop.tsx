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
 * Film for the front page, made by scripts/make_hero.py: a wide cut, a tall one for phones, and the seconds where
 * something is hit. Without the src/ui/hero folder, the drawn stadium plays instead.
 */
const film = import.meta.glob<string>('./hero/{wide,tall}.mp4', { eager: true, query: '?url', import: 'default' });
const cues = Object.values(import.meta.glob<{ slam: number[]; kick: number[] }>('./hero/hits.json', { eager: true, import: 'default' }))[0] ?? { slam: [], kick: [] };
export const hasClip = './hero/wide.mp4' in film && './hero/tall.mp4' in film;

/** The single-file version carries its film inside the page, and iPhones will only play that as a blob. */
function playable(url: string): { src: string; done: () => void } {
  if (!url.startsWith('data:')) return { src: url, done: () => {} };
  const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const src = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
  return { src, done: () => URL.revokeObjectURL(src) };
}

/** One scene sits behind the whole app. It plays on the front page and holds still, dimmed, behind the game. */
export function Backdrop({ screen }: { screen: Screen }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const home = screen === 'home';
  const now = useRef(home);
  const [rolling, setRolling] = useState(false);
  // Off when the phone won't play it: in Low Power Mode, or with reduced motion. Then the drawn stadium takes over.
  const showFilm = useRef(hasClip && !matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    let gone = false;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    import('./stadium').then(({ Stadium }) => {
      if (gone || !canvas.current) return;
      stadium = new Stadium(canvas.current, { still, logo: () => logo?.el.getBoundingClientRect() ?? null, onLogo: (move) => logo?.move(move) });
      stadium.withClip(showFilm.current && now.current);
      stadium.show(now.current);
    }).catch(() => { /* No WebGL. The page is complete without it. */ });
    return () => { gone = true; stadium?.dispose(); stadium = null; };
  }, []);
  useEffect(() => { now.current = home; stadium?.withClip(showFilm.current && home); stadium?.show(home); }, [home]);

  // Phones held upright get the cut that follows the player.
  const [tall, setTall] = useState(() => matchMedia('(max-aspect-ratio: 1/1)').matches);
  useEffect(() => {
    const query = matchMedia('(max-aspect-ratio: 1/1)');
    const turn = () => setTall(query.matches);
    query.addEventListener('change', turn);
    return () => query.removeEventListener('change', turn);
  }, []);

  useEffect(() => {
    const el = video.current;
    if (!el || !home || !showFilm.current) return;
    const { src, done } = playable(film[tall ? './hero/tall.mp4' : './hero/wide.mp4']!);
    let [frame, before, gone] = [0, 0, false];
    const passed = (times: number[], at: number) => times.some((h) => before < h && at >= h && at - before < 0.5);
    const watch = () => {
      frame = requestAnimationFrame(watch);
      const at = el.currentTime;
      const [slam, kick] = [passed(cues.slam, at), passed(cues.kick, at)];
      if (slam) stadium?.hit();
      if (slam || kick) el.animate([{ scale: kick ? '1.09' : '1.05', filter: `brightness(${kick ? 1.7 : 1.35})` }, { scale: '1', filter: 'brightness(1)' }], { duration: kick ? 420 : 520, easing: 'cubic-bezier(0.1, 0.9, 0.3, 1)' });
      before = at;
    };
    el.src = src;
    el.play().then(() => { if (gone) return; setRolling(true); watch(); }).catch(() => { if (gone) return; showFilm.current = false; stadium?.withClip(false); });
    return () => { gone = true; cancelAnimationFrame(frame); el.pause(); el.removeAttribute('src'); el.load(); done(); setRolling(false); };
  }, [home, tall]);

  return (
    <div aria-hidden className={`backdrop ${home ? 'is-home' : ''}`}>
      {hasClip && <video ref={video} muted loop playsInline preload="auto" className={rolling ? 'opacity-100' : 'opacity-0'} />}
      <canvas ref={canvas} />
      <div className="backdrop-shade" />
    </div>
  );
}
