// Copies every player, team and ballpark picture into public/art, so the game no longer depends on
// another repo staying public. Run it once while that repo is reachable: npm run fetch-art
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const BASE = process.env.ART_SOURCE ?? 'https://raw.githubusercontent.com/niwde787/baseball-legends/refs/heads';
const read = (name) => readFile(new URL(`../src/engine/data/${name}.ts`, import.meta.url), 'utf8');
const all = (text, pattern) => [...text.matchAll(pattern)].map((m) => m[1]);

const files = [
  ...(await readFile(new URL('../src/ui/pictures.ts', import.meta.url), 'utf8')).split(']')[0].split('[')[1].match(/\d+/g).map((id) => `players/id${id}.webp`),
  ...all(await read('teams'), /image: '([^']+)'/g).map((f) => `teams/${f}`),
  ...all(await read('stadiums'), /image: '([^']+)'/g).filter((f) => f !== 'SportsmansPark.jpg').map((f) => `stadiums/JPG/${f}`),
];
let saved = 0;
const missing = [];
const queue = [...files];
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let file = queue.shift(); file; file = queue.shift()) {
    const response = await fetch(`${BASE}/${file}`).catch(() => null);
    if (!response?.ok) { missing.push(file); continue; }
    const target = new URL(`../public/art/${file}`, import.meta.url);
    await mkdir(dirname(target.pathname.replace(/^\/([A-Za-z]:)/, '$1')), { recursive: true });
    await writeFile(target, Buffer.from(await response.arrayBuffer()));
    saved++;
  }
}));
console.log(`Saved ${saved} of ${files.length} pictures to public/art.`);
if (saved) console.log('Now add this line to a file named .env.local:  VITE_ART_BASE=./art');
if (missing.length) { console.log(`Couldn't get ${missing.length}, starting with ${missing[0]}`); process.exitCode = 1; }
