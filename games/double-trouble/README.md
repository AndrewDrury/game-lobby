# Double Trouble

A push-your-luck card game for 3 to 8 people or computer players, in the browser. Draw a card or stay; a number you already have ends your round. The first past 200 points wins. The rules, with every decision about edge cases, are in [docs/double-trouble/RULES.md](../../docs/double-trouble/RULES.md).

```
packages/engine/     the rules, as pure functions (no network, no clock)
packages/protocol/   messages between client and server, checked with zod
apps/server/         Cloudflare Worker: one Durable Object per room, plus the public list
apps/client/         Preact app
e2e/                 Playwright: whole games on desktop and phone size
```

The server decides everything: it holds the deck, says which choices are possible, and never sends the order of the cards.

## Commands

From the lobby's folder, `npm run dev` starts everything and serves this game at http://localhost:5173/double-trouble/. In this folder:

```sh
npm run check    # types, lint, translations, unit and server tests
npm run build    # the client, with a size budget
npm run e2e      # whole games in Chrome (ports 8798 and 5185)
```

## See every situation

Open `/double-trouble/?demo`: every situation in the game (choices, busts, Ruthless mode, ties, lost connections, the end) at every screen size, with 2 to 8 players, as you against computers, as all players yourself, or computers only.

`TEST_PACE_MS` in `apps/server/.dev.vars` makes the local server deal without pauses.

## Change a rule

Rules with more than one reading are switches in `packages/engine/src/config.ts` (`DEFAULT_RULES`), next to the deck and the points to reach.

## Deploy the server

```sh
cd apps/server
npx wrangler login     # once
npx wrangler deploy
```

Then set the repository variable `DOUBLE_TROUBLE_SERVER_URL` to the address it prints (no trailing slash) and run the "Check and deploy site" workflow again. Until then the live lobby shows the game as "coming soon". The Worker only accepts the origin in `ALLOWED_ORIGINS` (`apps/server/wrangler.jsonc`).
