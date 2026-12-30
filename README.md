# Baseball Legends

A text-based baseball simulator. Build a team from 281 players across baseball history and play it out: a single game, a best-of-seven, a 90-game season or a home run derby. Results are built on the real statistical record, 1871 to 2025.

Play it at https://niwde787.github.io/baseball-legends/. Every change to `main` is tested and published there automatically.

The original version is in `legacy/`.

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
| `npm run accuracy` | Replays real seasons and careers and compares them with history |
| `npm run fetch-art` | Copies your player and team pictures into the project |

There are no API keys, no server and no paid services. Teams and seasons are saved in the browser.

## Pictures

By default the game loads pictures from the `players` and `teams` branches of `niwde787/baseball-legends`. If they can't be reached, it draws its own instead. `src/ui/pictures.ts` lists which players have a portrait: when you upload another one, add its number there. To stop depending on that repo, run `npm run fetch-art` once while it's reachable, then put `VITE_ART_BASE=./art` in a file named `.env.local`.

Ballpark photos load from [Wikimedia Commons](https://commons.wikimedia.org). `src/ui/parkPhotos.ts` lists each one with its photographer and license, and the game shows that credit under the photo. Keep it there: most of the licenses require it. The game only crops them to fit.

## How it's laid out

- `src/engine/` is the simulation. It knows nothing about the screen, so it can be tested and reused on its own.
  - `matchup.ts` turns a batter, a pitcher and a park into probabilities.
  - `game.ts` plays one game: baserunning, steals, errors, pitching changes, decisions.
  - `accuracy.ts` replays real seasons and careers to check the engine.
  - `series.ts`, `season.ts`, `derby.ts`, `odds.ts` and `projection.ts` build on those.
  - `data/players.ts` and `data/history.ts` are generated from the historical record. `data/stadiums.ts` and `data/teams.ts` are yours to edit.
  - `winChance.ts` works out how much each scoring play mattered. Its table, `data/runs.ts`, comes from `npx vite-node scripts/win_table.ts`.
  - `flight.ts` flies a batted ball with gravity, drag and spin, after Alan Nathan's trajectory calculator. The home run derby uses it with each park's real wall heights, so every homer truly clears the wall. `src/ui/flightView.ts` draws it, and `src/ui/Ballpark.tsx` draws the small still parks in the same style.
- `src/ui/sound/` is the crowd and field noise. `cues.ts` decides what each play sounds like, and `scripts/make_sounds.py` made every sound from scratch, so there's nothing to license.
- `src/ui/HowScreen.tsx` is the "How the engine works" page. Its matchup steps come from `showWork` in `matchup.ts`, so they can't drift from the engine. Fixed numbers in its text, such as baserunning chances, need updating by hand if you change `game.ts`. The version at the bottom of every screen is the one in `package.json`.
- `src/store/` is saved state and what each button does.
- `src/ui/` is the screens. `stadium.ts` is the three.js night stadium behind them: it plays with the logo on the front page and dims behind the game. Remove `<Backdrop>` from `App.tsx` and everything else still works.
- The film on the front page is in `src/ui/hero`, cut by `scripts/make_hero.py` from three [Mixkit](https://mixkit.co/license/#videoFree) clips under the Stock Video Free License. Delete that folder and the drawn stadium plays instead. Only swap in footage you have a license for, since this repository and the site are public.
- `tests/` covers the rules of baseball, the bookkeeping and historical accuracy.

## How the history works

Each player is measured against the average player in the exact leagues and years he played, weighted by playing time. When two players meet, each brings the edge he really had. If they're from different times, the edge is converted by how widely talent was spread in each: standing far above the league was more common in 1920 than it is now.

Bunts, steals, runners thrown out, wild pitches and errors happen as often as they did in the leagues the players came from. Pitchers also have a small number for how much better or worse they were with men on base, worked out from their real ERAs by `scripts/hold.ts` and kept in `data/hold.ts`. `npx vite-node scripts/balance.ts` checks that hitters and pitchers meet on even terms.

After changing how runs score in `game.ts`, run `scripts/hold.ts`, then `scripts/win_table.ts`, then `npm run accuracy`.

Known limits: Negro League statistics are the recorded games only, and batter strikeouts there mostly weren't kept, so those hitters are given a league-average strikeout rate. Fielding and speed ratings are the game's own, not from the record. Steals come from real totals. Handedness, weather and injuries aren't modeled.

Every game has a seed. The same teams with the same seed always play the same game.

## Updating the numbers

`scripts/build_history.py` regenerates the data when a new season is added to the Lahman database:

```
git clone https://github.com/cdalzell/Lahman
pip install pyreadr pandas numpy
python scripts/build_history.py Lahman/data src/engine/data scripts/history
npm run accuracy && npm test
```

## Credits

Player and league statistics: [Lahman Baseball Database](https://sabr.org/lahman-database/), 1871 to 2025, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Totals and league averages were computed from it for this game. Anything you publish that includes `data/players.ts` or `data/history.ts` needs to keep this credit and share that data under the same license.

Ballpark factors come from [Baseball Savant](https://baseballsavant.mlb.com/leaderboard/statcast-park-factors) for the parks in use today and the [Seamheads Ballparks Database](https://www.seamheads.com/ballparks/) for the classics and the five versions of the Polo Grounds. Hiram Bithorn Stadium's factors were worked out from Retrosheet game logs. Retrosheet asks for this notice to stay with anything made from its data:

> The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties may contact Retrosheet at "www.retrosheet.org".

## Playing a friend

Two people share a room by code or link, draft against each other, and watch the same game in step. It needs a free Firebase project:

1. Turn on **Anonymous** sign-in under Authentication.
2. Create a **Realtime Database** and paste `database.rules.json` into its Rules tab.
3. Put the web app config, including `databaseURL`, in `src/net/config.ts`.

Until step 3 the game runs without rooms and doesn't mention them.

A room is only a list of moves. `src/engine/room.ts` replays it, so both phones reach the same draft and the same game without sending any plays. Rooms hold two display names, team names and ballparks, and no email addresses. Only the two players can read a room once it's full, and nobody can list rooms.

### Records and the leaderboard

`src/net/records.ts` keeps wins and losses against friends. Both phones report how a game comes out the moment it starts, and it only counts if they agree. The rules make sure a game is counted once, for both players at the same time, and at most 14 times a day between the same two people. Someone with two devices can still play themselves, and no rule can stop that.

The rules come from `scripts/make_rules.mjs`. After changing it, run `node scripts/make_rules.mjs` and paste `database.rules.json` into the console again.

The game asks for an email before the first game (`src/ui/Welcome.tsx`). It's kept in the database under `emails`, next to the id that player's record uses, and shows in the Firebase console under Realtime Database. The rules let no other player read it. A player can remove it on the Leaderboard screen.

A record starts out tied to one phone. Players can save it with an email address and password, or with Google, and pick it up on another device. Firebase Authentication keeps the passwords, and nobody can read them.

To offer email, turn on **Email/Password** under Authentication, Sign-in method, and set `emailSignIn` in `src/net/config.ts`. Leave the email link option off: the free plan only sends 5 of those a day.

To offer Google sign-in, turn it on in the Firebase console, add the site's address under Authentication, Settings, Authorized domains, and set `googleSignIn` in `src/net/config.ts`.
