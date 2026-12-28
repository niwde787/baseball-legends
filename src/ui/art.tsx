import { useState } from 'react';
import { identities } from '../engine/data/teams';
import type { EraId, Player, Stadium } from '../engine/types';
import { NO_PHOTO, PORTRAITS } from './pictures';

const BASE: string = import.meta.env.VITE_ART_BASE ?? 'https://raw.githubusercontent.com/niwde787/baseball-legends/refs/heads';

// If the pictures can't be reached, stop asking after a few tries and use the drawn versions.
let failures = 0;
let successes = 0;
const reachable = () => BASE !== '' && (successes > 0 || failures < 4);

function Picture({ path, alt, className, fallback }: { path: string; alt: string; className: string; fallback: React.ReactNode }) {
  const [failed, setFailed] = useState(false);
  if (failed || !reachable()) return fallback;
  return <img src={`${BASE}/${path}`} alt={alt} loading="lazy" decoding="async" className={className} onLoad={() => successes++} onError={() => { failures++; setFailed(true); }} />;
}

export const ERA_COLORS: Record<EraId, string> = {
  dead: '#8a6f4d', '30s': '#b4552f', '50s': '#2c7fb8', '70s': '#c9791c', '80s': '#c23a63', '90s': '#249079', modern: '#4a66d8',
};

const initials = (name: string) => {
  const words = name.replace(/\b(Jr|Sr)\.?$/, '').trim().split(/\s+/);
  return `${words[0]![0]}${words.length > 1 ? words.at(-1)![0] : ''}`;
};

export function Portrait({ player, size = 44 }: { player: Player; size?: number }) {
  const style = { width: size, height: size };
  const drawn = (
    <span aria-hidden style={{ ...style, background: `linear-gradient(145deg, color-mix(in oklab, ${ERA_COLORS[player.era]} 88%, white), color-mix(in oklab, ${ERA_COLORS[player.era]} 72%, black))`, fontSize: size * 0.38 }} className="num grid shrink-0 place-items-center rounded-full text-white">
      {initials(player.name)}
    </span>
  );
  return (
    <span className="shrink-0" style={style}>
      {PORTRAITS.has(player.id) ? <Picture key={player.id} path={`players/id${player.id}.webp`} alt="" className="size-full rounded-full bg-white object-cover object-top" fallback={drawn} /> : drawn}
    </span>
  );
}

function colorsFor(name: string): [string, string] {
  const known = identities.find((i) => i.name === name);
  if (known) return known.colors;
  let hash = 0;
  for (const c of name) hash = (hash * 31 + c.codePointAt(0)!) >>> 0;
  return identities[hash % identities.length]!.colors;
}

export function Badge({ name, size = 40 }: { name: string; size?: number }) {
  const [main, trim] = colorsFor(name);
  const known = identities.find((i) => i.name === name);
  const letters = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  const drawn = (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden className="block">
      <rect width="40" height="40" rx="10" fill={main} />
      <path d="M0 30L40 14V30a10 10 0 0 1-10 10H10A10 10 0 0 1 0 30Z" fill="#000" opacity=".2" />
      <text x="20" y="27.5" textAnchor="middle" fill={trim} fontFamily="Archivo Variable, system-ui, sans-serif" fontWeight="800" fontSize={letters.length > 1 ? 17 : 21}>{letters}</text>
    </svg>
  );
  return (
    <span className="inline-block shrink-0" style={{ width: size, height: size }}>
      {known ? <Picture key={name} path={`teams/${known.image}`} alt="" className="size-full object-contain" fallback={drawn} /> : drawn}
    </span>
  );
}

export const ParkPhoto = ({ stadium }: { stadium: Stadium }) => NO_PHOTO.has(stadium.name) ? null : <Picture key={stadium.name} path={`stadiums/JPG/${stadium.image}`} alt={stadium.name} className="mt-3 aspect-video w-full rounded-sm object-cover" fallback={null} />;

// --- Ballparks, drawn from their real dimensions ----------------------------------------------------

export const polar = (feet: number, degrees: number) => {
  const a = (degrees * Math.PI) / 180;
  return { x: feet * Math.sin(a), y: -feet * Math.cos(a) };
};

export function fencePath({ dimensions: d }: Stadium): string {
  const points = [polar(d.left, -45), polar(d.leftCenter, -22.5), polar(d.center, 0), polar(d.rightCenter, 22.5), polar(d.right, 45)];
  let path = `M0 0L${points[0]!.x} ${points[0]!.y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)]!, points[i]!, points[i + 1]!, points[Math.min(points.length - 1, i + 2)]!];
    path += `C${p1.x + (p2.x - p0.x) / 6} ${p1.y + (p2.y - p0.y) / 6} ${p2.x - (p3.x - p1.x) / 6} ${p2.y - (p3.y - p1.y) / 6} ${p2.x} ${p2.y}`;
  }
  return `${path}Z`;
}

export function Ballpark({ stadium, className, labels = false, children, top = 500 }: { stadium: Stadium; className?: string; labels?: boolean; children?: React.ReactNode; top?: number }) {
  const { dimensions: d } = stadium;
  const marks = [[d.left, -45], [d.leftCenter, -22.5], [d.center, 0], [d.rightCenter, 22.5], [d.right, 45]] as const;
  return (
    <svg viewBox={`-345 -${top} 690 ${top + 25}`} className={className} role="img" aria-label={`${stadium.name}: ${d.left} feet to left, ${d.center} to center, ${d.right} to right`}>
      <path d={fencePath(stadium)} fill="#3f8157" stroke="#f6f1e2" strokeWidth="5" strokeLinejoin="round" />
      <path d="M0 0L-67 -67A95 95 0 0 1 67 -67Z" fill="#b98556" transform="scale(1.45)" />
      <path d="M0 0L-64 -64L0 -127L64 -64Z" fill="#3f8157" transform="translate(0 -6) scale(.93)" />
      {labels && marks.map(([feet, angle]) => {
        const p = polar(feet + 30, angle);
        return <text key={angle} x={p.x} y={p.y + 8} textAnchor="middle" fontSize="34" className="num" fill="#f6f1e2">{feet}</text>;
      })}
      {children}
    </svg>
  );
}
