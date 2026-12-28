# Baseball Legends

Build a team from 281 players across baseball history and play it out: a single game, a best-of-seven, a 90-game season or a home run derby.

## Run it

Needs [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run build` | Builds the site into `dist/` |
| `npm run build:single` | Packs the whole game into one HTML file in `dist-single/` |
| `npm test` | Runs the tests |
| `npm run balance` | Prints how realistic and how fair the engine is |
| `npm run fetch-art` | Copies your player, team and park pictures into the project |

There are no API keys, no server and no paid services. Teams and seasons are saved in the browser.

## Pictures

By default the game loads pictures from the `players`, `teams` and `stadiums` branches of `niwde787/baseball-legends`. If they can't be reached, it draws its own instead. To stop depending on that repo, run `npm run fetch-art` once while it's reachable, then put `VITE_ART_BASE=./art` in a file named `.env.local`.

## How it's laid out

- `src/engine/` is the simulation. It knows nothing about the screen, so it can be tested and reused on its own.
  - `matchup.ts` turns a batter, a pitcher and a park into probabilities. **Era baselines and balance settings are at the top.**
  - `game.ts` plays one game: baserunning, pitching changes, decisions.
  - `pitches.ts` plays out the count for each plate appearance.
  - `series.ts`, `season.ts`, `derby.ts`, `odds.ts` and `projection.ts` build on those.
  - `data/` holds players, parks and team names.
- `src/store/` is saved state and what each button does.
- `src/ui/` is the screens.
- `tests/` covers the rules of baseball, the bookkeeping, realism and era balance.

Every game has a seed. The same teams with the same seed always play the same game.

## Changing things

- **Add a player:** add a line to `src/engine/data/players.ts` with a new `id`. Ratings update by themselves.
- **Tune the engine:** edit `matchup.ts`, then run `npm run balance` and `npm test`. The tests fail if results drift outside big-league ranges.
