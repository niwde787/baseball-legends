import { memo } from 'react';
import { wall } from '../engine/flight';
import type { Stadium } from '../engine/types';
import { PARK } from './parkColors';

/**
 * Every park drawn the way the home run derby shows it: tilted, from high behind home plate, with its real distances and
 * wall heights. It's plain SVG, so a screen can hold all of them at once.
 */
const TILT = (36 * Math.PI) / 180;
const AWAY = 1450;
const LOOK = 190; // feet out from home plate, in the middle of the picture
const [SIN, COS] = [Math.sin(TILT), Math.cos(TILT)];

type Point = [x: number, y: number];
/** Feet from home plate (right, up, toward center) to a spot in the picture. */
export function place(x: number, up: number, out: number): Point {
  const z = out - LOOK;
  const scale = AWAY / (AWAY + z * COS - up * SIN);
  return [x * scale, -(z * SIN + up * COS) * scale];
}
/** The spot on the ground this many feet out, from -45 degrees (left-field line) to 45 (right-field line). */
export const ground = (feet: number, degrees: number, up = 0): Point => { const a = (degrees * Math.PI) / 180; return place(feet * Math.sin(a), up, feet * Math.cos(a)); };

const draw = (points: Point[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
const flat = (points: [number, number][], up = 0) => draw(points.map(([x, z]) => place(x, up, z)));
const disc = (z: number, r: number, x = 0) => flat(Array.from({ length: 20 }, (_, i) => [x + r * Math.cos((i / 20) * 2 * Math.PI), z + r * Math.sin((i / 20) * 2 * Math.PI)]));
const BASE = 63.6;

function shapes(stadium: Stadium) {
  const fence = wall(stadium);
  const grow = (p: { x: number; z: number }, by: number): [number, number] => { const n = Math.hypot(p.x, p.z); return [p.x * (1 + by / n), p.z * (1 + by / n)]; };
  const [left, right] = [fence[0]!, fence.at(-1)!];
  const back = Array.from({ length: 13 }, (_, i): [number, number] => { const a = -Math.PI * (0.25 + (i / 12) * 0.5); return [62 * Math.cos(a), 62 * Math.sin(a)]; });
  const base: [number, number][] = [...fence.map((p) => grow(p, 9)), [right.x + 34, right.z - 34], ...back, [left.x - 34, left.z - 34]];
  const edge = base.map(([x, z], i) => { const [u, v] = base[(i + 1) % base.length]!; return draw([place(x, 0, z), place(u, 0, v), place(u, -16, v), place(x, -16, z)]); }).join('');
  const arc: [number, number][] = [];
  for (let a = -90; a <= 90; a += 4) { const t = (a * Math.PI) / 180; const [x, z] = [95 * Math.sin(t), 60.5 + 95 * Math.cos(t)]; if (Math.abs(x) <= z) arc.push([x, z]); }
  // Panels that face home plate straight on are the brightest.
  const panels = new Map<number, string>();
  let top = '';
  for (let i = 0; i < fence.length - 1; i++) {
    const [a, b] = [fence[i]!, fence[i + 1]!];
    const h = b.height;
    const [[cx, cz], [dx, dz]] = [grow(a, 6), grow(b, 6)];
    const shade = Math.round((0.42 + (Math.abs(b.x - a.x) / Math.hypot(b.x - a.x, b.z - a.z)) * 0.3) * 20) / 20;
    panels.set(shade, (panels.get(shade) ?? '') + draw([place(a.x, 0, a.z), place(b.x, 0, b.z), place(b.x, h, b.z), place(a.x, h, a.z)]));
    // Where the wall steps up or down, close off its end.
    if (a.height !== h) top += draw([place(a.x, Math.min(a.height, h), a.z), place(cx, Math.min(a.height, h), cz), place(cx, Math.max(a.height, h), cz), place(a.x, Math.max(a.height, h), a.z)]);
    top += draw([place(a.x, h, a.z), place(b.x, h, b.z), place(dx, h, dz), place(cx, h, cz)]);
  }
  return {
    edge, base: flat(base), grass: flat([[0, 0], ...fence.map((p) => grow(p, -15))]), dirt: flat([[0, 0], ...arc]),
    infield: flat([[-BASE + 9, BASE], [0, 2 * BASE - 9], [BASE - 9, BASE], [0, 9]]),
    lines: [left, right].map((p) => { const [[x, y], [u, v]] = [place(0, 0, 0), place(p.x, 0, p.z)]; return `M${x} ${y}L${u} ${v}`; }).join(''),
    poles: [left, right].map((p) => { const [[x, y], [u, v]] = [place(p.x, 0, p.z), place(p.x, 55, p.z)]; return `M${x} ${y}L${u} ${v}`; }).join(''),
    panels: [...panels].map(([shade, path]) => ({ path, fill: `rgb(${[246, 248, 253].map((c) => Math.round(c * shade ** (1 / 2.2))).join(' ')})` })), top,
  };
}

export const Ballpark = memo(function Ballpark({ stadium, className, labels = false, children }: { stadium: Stadium; className?: string; labels?: boolean; children?: React.ReactNode }) {
  const { dimensions: d, walls: h } = stadium;
  const s = shapes(stadium);
  const marks = [[d.left, -45, h.left], [d.leftCenter, -22.5, h.leftCenter], [d.center, 0, h.center], [d.rightCenter, 22.5, h.rightCenter], [d.right, 45, h.right]] as const;
  return (
    <svg viewBox={labels ? '-325 -208 650 404' : '-292 -172 584 366'} className={className} role="img" aria-label={stadium.open ? `${stadium.name}: no outfield wall` : `${stadium.name}: ${d.left} feet to left, ${d.center} to center, ${d.right} to right`}>
      <path d={s.edge} fill={PARK.side} stroke={PARK.side} />
      <path d={s.base} fill={PARK.track} />
      <path d={s.grass} fill={PARK.grass} />
      <path d={s.dirt} fill={PARK.dirt} />
      <path d={s.infield} fill={PARK.grass} />
      <path d={disc(60.5, 9) + disc(0, 13)} fill={PARK.dirt} />
      <path d={s.lines} stroke={PARK.line} strokeWidth="2.2" fill="none" />
      <path d={disc(BASE, 4, -BASE) + disc(2 * BASE, 4) + disc(BASE, 4, BASE)} fill={PARK.chalk} />
      {!stadium.open && s.panels.map(({ path, fill }) => <path key={fill} d={path} fill={fill} stroke={fill} strokeWidth="0.6" />)}
      {!stadium.open && <path d={s.top} fill={PARK.chalk} stroke={PARK.chalk} strokeWidth="1" strokeLinejoin="round" />}
      <path d={s.poles} stroke={PARK.far} strokeWidth="2.6" fill="none" />
      {labels && !stadium.open && marks.map(([feet, angle, tall]) => {
        const [x, y] = ground(feet + 10, angle, tall);
        return <text key={angle} x={x + angle * 0.8} y={y - 12} textAnchor="middle" fontSize="27" className="num" fill={PARK.chalk}>{feet}</text>;
      })}
      {children}
    </svg>
  );
});
