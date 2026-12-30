# Game Lobby

One website that holds several games. The lobby is the front page; picking a game opens that game's own full app.

```
apps/lobby/             the front page (Vite + Preact)
games/color-dice/       Color Dice, a git submodule of its own repository
games/double-trouble/   Double Trouble, a git submodule of its own repository
games.json              the list of games: the lobby cards, dev servers and builds all read it
scripts/                setup, dev and build for the whole site
```

The site is served as `/` (lobby) and `/<game id>/` (each game). Games are self-contained: own dependencies, own server, own tests.

## Run it

Use the Node version in `.nvmrc` (`nvm use`).

```sh
git clone --recurse-submodules <this repo>
npm ci
npm run setup     # fetches submodules, installs each game, creates local server settings
npm run dev       # everything on http://localhost:5173
```

`npm run check` runs typecheck, lint and tests for the lobby. Each game's own checks run inside its folder.

`npm run build` puts the full site in `dist/`; `npm run preview` serves it on http://localhost:4173. The preview serves static files only, so start a game's server separately if you want to create rooms.

## Update a game

Commit and push in the game's own repository ([color-dice](https://github.com/AndrewDrury/color-dice) or [double-trouble](https://github.com/AndrewDrury/double-trouble)) as usual, then move this repo to the new version:

```sh
git submodule update --remote games/double-trouble
git commit -am "Update Double Trouble"
```

Each game's README covers its commands and tests. Double Trouble also has a demo page (`/double-trouble/?demo`, every situation in the game on one page), and its rules are in its `docs/` folder.

## Add a game

1. Create its own repository and add it as a submodule at `games/<id>/` (`git submodule add <url> games/<id>`), with its own `package.json` and `package-lock.json`. Its client build must honor `VITE_BASE`, and read its server address from `VITE_SERVER_URL` if it has one. `VITE_LOBBY_URL` is the address for its link back to the lobby.
2. Add cover art at `apps/lobby/public/art/<id>.svg` (640 by 360).
3. Add it to `games.json`. `"status": "soon"` shows a card that can't be opened; `"ready"` needs `dir`, `build` and `dev`, with an unused port. `serverUrlEnv` names the variable holding its production server address; pass that variable to the build step in `.github/workflows/deploy.yml` too. `seats`, `sessionsKey` and `dev.serverUrl` let a table move between games after a finished game: each build gets the other games of the site in `VITE_OTHER_GAMES`.

## Stats

Each finished game is saved in the player's browser, one history per game, under the `historyKey` in `games.json`. A game shows only its own history. The lobby reads all of them (same origin, same `localStorage`) and shows totals, a per-game table and recent games. Nothing is sent to a server, so stats belong to one browser.

A history is a JSON array, oldest first, of:

```ts
{
  code: string;          // room code
  game: number;          // game number in that room; code + game is unique
  result: "W" | "T" | "L";
  at: number;            // epoch ms
  myScore?: number;
  opponents?: { name: string; score: number }[]; // extra fields are fine
}
```

## Deploy

`.github/workflows/deploy.yml` publishes to GitHub Pages on every push to `main`. In the GitHub repository, set Pages to deploy from GitHub Actions and add the variables `COLOR_DICE_SERVER_URL` and `DOUBLE_TROUBLE_SERVER_URL` (the deployed Worker addresses, no trailing slash). Until a game's variable is set, the live lobby shows that game as "coming soon"; only Color Dice is required. Servers are deployed from each game's own repository.
