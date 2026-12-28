import type { PlayEvent } from '../engine/types';
import { Badge } from './art';
import { Plate } from './bits';

export interface BoardTeam { name: string; line: (number | '')[]; runs: number; hits: number | ''; errors: number | '' }

export function Scoreboard({ away, home, batting }: { away: BoardTeam; home: BoardTeam; batting?: 'away' | 'home' | null }) {
  const innings = Math.max(9, away.line.length, home.line.length);
  // Long games slide along, so the board always fits.
  const first = Math.max(0, innings - 9);
  const columns = Array.from({ length: 9 }, (_, i) => first + i);
  return (
    <div className="overflow-hidden rounded-2xl glass px-2 py-3 sm:px-5 sm:py-4">
      <table className="w-full table-fixed text-center">
        <thead>
          <tr className="text-sm text-dim">
            <th className="w-10 text-left sm:w-44"><span className="sr-only">Team</span></th>
            {columns.map((i) => <th key={i} scope="col" className="font-bold">{i + 1}</th>)}
            <th scope="col" className="w-[10.5%] pl-1 text-gold"><abbr title="Runs" className="no-underline">R</abbr></th>
            <th scope="col" className="w-[8%]"><abbr title="Hits" className="no-underline">H</abbr></th>
            <th scope="col" className="w-[7%]"><abbr title="Errors" className="no-underline">E</abbr></th>
          </tr>
        </thead>
        <tbody>
          {([['away', away], ['home', home]] as const).map(([side, team]) => (
            <tr key={side}>
              <th scope="row" className="text-left">
                <span className="flex items-center gap-2">
                  <span className={`rounded-[10px] block ${batting === side ? 'ring-2 ring-gold ring-offset-2 ring-offset-panel' : ''}`}><Badge name={team.name} size={32} /></span>
                  <span className="num hidden truncate text-xl sm:block">{team.name}</span>
                  <span className="sr-only sm:hidden">{team.name}</span>
                </span>
              </th>
              {columns.map((i) => <td key={i} className="p-0"><Plate value={team.line[i] ?? ''} className={`${team.line[i] === 0 ? 'text-dim!' : ''} h-11 text-lg font-semibold! sm:h-14 sm:text-2xl`} /></td>)}
              <td className="p-0 pl-1"><Plate value={team.runs} className="h-11 text-2xl text-gold! sm:h-14 sm:text-4xl" /></td>
              <td className="p-0"><Plate value={team.hits} className="h-11 text-lg font-semibold! sm:h-14 sm:text-2xl" /></td>
              <td className="p-0"><Plate value={team.errors} className="h-11 text-lg font-semibold! sm:h-14 sm:text-2xl" /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Rebuilds the scoreboard as it stood after `count` plays. */
export function boardAt(events: PlayEvent[], count: number, names: { away: string; home: string }): { away: BoardTeam; home: BoardTeam } {
  const make = (name: string): BoardTeam => ({ name, line: [], runs: 0, hits: 0, errors: 0 });
  const away = make(names.away);
  const home = make(names.home);
  for (const e of events.slice(0, count)) {
    const [bat, field] = e.top ? [away, home] : [home, away];
    if (e.kind === 'inning') bat.line.push(0);
    if (e.kind !== 'play') continue;
    bat.line[bat.line.length - 1] = Number(bat.line.at(-1)) + (e.runs ?? 0);
    bat.runs = e.top ? e.score.away : e.score.home;
    if (e.outcome === 'single' || e.outcome === 'double' || e.outcome === 'triple' || e.outcome === 'homer') bat.hits = Number(bat.hits) + 1;
    if (e.outcome === 'error' || e.outcome === 'miscue') field.errors = Number(field.errors) + 1;
  }
  return { away, home };
}
