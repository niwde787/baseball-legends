import { Search } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { players } from '../engine/data/players';
import { ERA_IDS, ERA_LABELS } from '../engine/matchup';
import { careerAverage, careerEra, careerOnBase, careerSlugging, formatRate } from '../engine/stats';
import type { EraId, Player, Status } from '../engine/types';
import { Portrait } from './art';
import { Modal } from './bits';

type Side = 'bat' | 'arm';
interface Sort { id: string; label: string; value: (p: Player) => number }
const SORTS: Record<Side, readonly Sort[]> = {
  bat: [
    { id: 'rating', label: 'Rating', value: () => 0 }, { id: 'avg', label: 'Average', value: (p) => careerAverage(p.batting!) },
    { id: 'hr', label: 'Home runs', value: (p) => p.batting!.hr }, { id: 'sb', label: 'Steals', value: (p) => p.batting!.sb }, { id: 'glove', label: 'Fielding', value: (p) => p.defense ?? 0 },
  ],
  arm: [
    { id: 'rating', label: 'Rating', value: () => 0 }, { id: 'era', label: 'ERA', value: (p) => -careerEra(p.pitching!) }, { id: 'so', label: 'Strikeouts', value: (p) => p.pitching!.so },
    { id: 'w', label: 'Wins', value: (p) => p.pitching!.w }, { id: 'sv', label: 'Saves', value: (p) => p.pitching!.sv },
  ],
};

interface Props {
  title: string;
  side: Side;
  rating: (p: Player) => number;
  allowed: (p: Player) => boolean;
  onPick: (p: Player) => void;
  onClose: () => void;
}

export function PlayerPicker({ title, side, rating, allowed, onPick, onClose }: Props) {
  const [search, setSearch] = useState('');
  const [era, setEra] = useState<EraId | ''>('');
  const [status, setStatus] = useState<Status | ''>('');
  const [sort, setSort] = useState('rating');
  const query = useDeferredValue(search.trim().toLowerCase());

  const list = useMemo(() => {
    const plain = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    const by = sort === 'rating' ? rating : SORTS[side].find((s) => s.id === sort)!.value;
    return players
      .filter((p) => (!era || p.era === era) && (!status || p.status === status) && plain(p.name).includes(plain(query)) && allowed(p))
      .toSorted((a, b) => by(b) - by(a) || rating(b) - rating(a));
  }, [query, era, status, sort, side, rating, allowed]);

  return (
    <Modal title={title} onClose={onClose}>
      <div className="grid gap-2 border-b border-rail p-3 sm:grid-cols-3">
        <label className="relative sm:col-span-3">
          <span className="sr-only">Search by name</span>
          <Search className="absolute top-3 left-3 size-5 text-dim" aria-hidden />
          <input type="search" className="field pl-10" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <div className="grid grid-cols-3 gap-2 sm:col-span-3">
          <select aria-label="Era" className="field" value={era} onChange={(e) => setEra(e.target.value as EraId | '')}>
            <option value="">Any era</option>{ERA_IDS.map((id) => <option key={id} value={id}>{ERA_LABELS[id]}</option>)}
          </select>
          <select aria-label="Status" className="field" value={status} onChange={(e) => setStatus(e.target.value as Status | '')}>
            <option value="">Everyone</option><option>Hall of Famer</option><option>Legend</option><option>Active</option>
          </select>
          <select aria-label="Sort by" className="field" value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS[side].map((s) => <option key={s.id} value={s.id}>By {s.label === 'ERA' ? 'ERA' : s.label.toLowerCase()}</option>)}
          </select>
        </div>
      </div>
      <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain p-3">
        {list.map((p) => (
          <li key={p.id} style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 84px' }}>
            <button onClick={() => onPick(p)} className="glass flex w-full items-center gap-3 rounded-xl p-2.5 pr-4 text-left hover:bg-chalk/10">
              <Portrait player={p} size={46} />
              <span className="min-w-0 flex-1">
                <span className="num block truncate text-lg leading-tight">{p.name}</span>
                <span className="block truncate text-sm text-dim">{career(p)}</span>
                <span className="block truncate text-[0.95rem]">{playerFacts(p, side)}</span>
              </span>
              <span className="num text-3xl" aria-label={`Rated ${rating(p)}`}>{rating(p)}</span>
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="py-10 text-center text-dim">Nobody matches. Try a different name or era.</li>}
      </ul>
    </Modal>
  );
}

export const career = (p: Player) => `${p.years[0]} to ${p.status === 'Active' ? 'now' : p.years[1]}, ${p.team}`;
/** Career average, on-base and slugging, the way a stat line is usually written. */
export const slash = (p: Player) => [careerAverage, careerOnBase, careerSlugging].map((f) => formatRate(f(p.batting!))).join(' / ');

export function playerFacts(p: Player, side: Side): string {
  if (side === 'arm') {
    const s = p.pitching!;
    return `${careerEra(s).toFixed(2)} ERA, ${s.so.toLocaleString()} K, ${s.sv >= 100 ? `${s.sv} SV` : `${s.w} W`}`;
  }
  const s = p.batting!;
  return `${slash(p)}, ${s.hr} HR`;
}
