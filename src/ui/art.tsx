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
