import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { getPlayer } from '../engine/data/players';
import { getStadium } from '../engine/data/stadiums';
import { identities } from '../engine/data/teams';
import { simulateGame } from '../engine/game';
import { createRng, randomSeed } from '../engine/rng';
import { createSeason, finalists, isRegularSeasonOver, playDay, playFixture, userFixture, type Season } from '../engine/season';
import { playNext, seriesWinner, type Series } from '../engine/series';
import { emptyTeam, fillTeam, PRESETS, rosterIds } from '../engine/teams';
import type { GameResult, Team } from '../engine/types';
import { go } from '../ui/route';

export type Mode = 'game' | 'series' | 'season';
export type LiveFrom = 'game' | 'series' | 'season' | 'playoffs';
export interface Live { result: GameResult; from: LiveFrom; title: string }

interface State {
  mode: Mode;
  teams: [Team, Team];
  series: Series | null;
  season: Season | null;
  /** The championship at the end of a season. Its two teams come from `season.teams`. */
  playoffs: { series: Series; clubs: [number, number] } | null;
  live: Live | null;
  sound: boolean;
  setSound: (on: boolean) => void;
  setMode: (mode: Mode) => void;
  setTeam: (index: 0 | 1, team: Team) => void;
  swapTeams: () => void;
  playGame: () => void;
  startSeries: () => void;
  advanceSeries: (kind: 'series' | 'playoffs', how: 'watch' | 'sim' | 'rest') => void;
  startSeason: () => void;
  watchDay: () => void;
  simDays: (days: number) => void;
  startPlayoffs: () => void;
  quitSeason: () => void;
}

function starterTeams(): [Team, Team] {
  const rng = createRng(1);
  // Two different clubs meet the first time someone opens the game.
  const first = Math.floor(Math.random() * identities.length);
  const second = (first + 1 + Math.floor(Math.random() * (identities.length - 1))) % identities.length;
  const golden = fillTeam(emptyTeam(identities[first]!.name, "Sportsman's Park"), { rng, style: 'best', eras: PRESETS[0]!.eras });
  return [golden, fillTeam(emptyTeam(identities[second]!.name, 'Dodger Stadium'), { rng, style: 'best', eras: PRESETS[3]!.eras, taken: rosterIds(golden) })];
}

/** Saving is a convenience. If the browser blocks storage or runs out of room, the game carries on. */
const safeStorage: StateStorage = {
  getItem: (key) => { try { return localStorage.getItem(key); } catch { return null; } },
  setItem: (key, value) => { try { localStorage.setItem(key, value); } catch { /* not saved */ } },
  removeItem: (key) => { try { localStorage.removeItem(key); } catch { /* nothing to remove */ } },
};

const validTeam = (team: Team): boolean => {
  try {
    getStadium(team.stadium);
    for (const id of [...Object.values(team.roster), ...team.order]) getPlayer(id);
    return typeof team.name === 'string';
  } catch { return false; }
};

const liveTitle = (series: Series, prefix: string) => `${prefix}, game ${series.games.length}`;

export const useGame = create<State>()(
  persist(
    (set, get) => ({
      mode: 'game',
      teams: starterTeams(),
      series: null,
      season: null,
      playoffs: null,
      live: null,
      sound: true,
      setSound: (sound) => set({ sound }),

      setMode: (mode) => set({ mode }),
      setTeam: (index, team) => set(({ teams }) => ({ teams: index === 0 ? [team, teams[1]] : [teams[0], team] })),
      swapTeams: () => set(({ teams }) => ({ teams: [teams[1], teams[0]] })),

      playGame: () => {
        const [away, home] = get().teams;
        const seed = randomSeed();
        set({ live: { from: 'game', title: `${away.name} at ${home.name}`, result: simulateGame(away, home, { seed, rotation: { away: seed % 6, home: (seed >> 4) % 6 } }) } });
        go('game');
      },

      startSeries: () => {
        set(({ teams }) => ({ series: { teams, length: 7, games: [] } }));
        go('series');
      },

      advanceSeries: (kind, how) => {
        const { series: regular, playoffs } = get();
        let series = kind === 'series' ? regular : playoffs?.series;
        if (!series) return;
        do {
          if (seriesWinner(series) !== null) break;
          series = { ...series, games: [...series.games, playNext(series, randomSeed())] };
        } while (how === 'rest');
        if (kind === 'series') set({ series });
        else if (playoffs) set({ playoffs: { ...playoffs, series } });
        if (how === 'watch') {
          const { result } = series.games.at(-1)!;
          set({ live: { result, from: kind, title: liveTitle(series, kind === 'series' ? 'Best of seven' : 'Championship') } });
          go('game');
        }
      },

      startSeason: () => {
        set(({ teams }) => ({ season: createSeason(teams[0], createRng(randomSeed())), playoffs: null }));
        go('season');
      },

      watchDay: () => {
        const { season } = get();
        const fixture = season && userFixture(season);
        if (!fixture) return;
        const result = playFixture(season, fixture, randomSeed(), true);
        set({ season: playDay(season, createRng(randomSeed()), result), live: { result, from: 'season', title: `Day ${season.day}` } });
        go('game');
      },

      simDays: (days) => {
        let { season } = get();
        if (!season) return;
        const rng = createRng(randomSeed());
        for (let i = 0; i < days && !isRegularSeasonOver(season); i++) season = playDay(season, rng);
        set({ season });
      },

      startPlayoffs: () => {
        const { season } = get();
        if (!season) return;
        const clubs = finalists(season);
        set({ playoffs: { clubs, series: { teams: [season.teams[clubs[0]]!, season.teams[clubs[1]]!], length: 7, games: [] } } });
      },

      quitSeason: () => { set({ season: null, playoffs: null }); go('home'); },
    }),
    {
      name: 'baseball-legends',
      version: 2,
      // Stats gained steals and hit batters in version 2, so older seasons can't continue. Your teams carry over.
      migrate: (saved, version) => (version < 2 ? { mode: (saved as State).mode, teams: (saved as State).teams } : saved) as State,
      storage: createJSONStorage(() => safeStorage),
      partialize: ({ mode, teams, series, season, playoffs, sound }) => ({ mode, teams, series, season, playoffs, sound }),
      merge: (saved, current) => {
        const data = (saved ?? {}) as Partial<State>;
        const everyTeam = [...(data.teams ?? []), ...(data.series?.teams ?? []), ...(data.season?.teams ?? []), ...(data.playoffs?.series.teams ?? [])];
        return data.teams?.length === 2 && everyTeam.every(validTeam) ? { ...current, ...data } : current;
      },
    },
  ),
);
