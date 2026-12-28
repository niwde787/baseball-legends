import { createRng } from '../src/engine/rng';
import { emptyTeam, fillTeam, rosterIds } from '../src/engine/teams';
import type { Team } from '../src/engine/types';

export function twoTeams(seed: number): [Team, Team] {
  const rng = createRng(seed);
  const a = fillTeam(emptyTeam('Visitors', 'Coors Field'), { rng, style: 'random' });
  const b = fillTeam(emptyTeam('Hosts', 'Fenway Park'), { rng, style: 'random', taken: rosterIds(a) });
  return [a, b];
}
