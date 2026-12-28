import { getPlayer } from '../engine/data/players';
import { leaderboards, type Entry } from '../engine/leaders';
import { Portrait } from './art';

export function Leaders({ entries, games, teamName, mine }: { entries: Entry[]; games: number; teamName: (team: number) => string; mine?: number }) {
  const { batting, pitching } = leaderboards(entries, games);
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[...batting, ...pitching].map((board) => (
        <section key={board.title} aria-label={board.title} className="rounded-xl bg-plate/70 p-3">
          <h3 className="mb-1 text-xl">{board.title}</h3>
          {board.rows.length === 0 && <p className="text-dim">Nobody qualifies yet.</p>}
          <ol>
            {board.rows.map(({ entry, value }, i) => (
              <li key={`${entry.team}:${entry.playerId}`} className={`flex items-center gap-2 border-t border-rail py-1.5 first:border-0 ${entry.team === mine ? 'text-gold' : ''}`}>
                {i === 0 && <Portrait player={getPlayer(entry.playerId)} size={38} />}
                <span className="min-w-0 flex-1 leading-tight"><span className="block truncate font-semibold">{getPlayer(entry.playerId).name}</span><span className="block truncate text-base text-dim">{teamName(entry.team)}</span></span>
                <span className="num text-xl">{value}</span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
