// Runs the lobby on http://localhost:5173 plus every ready game's client and server.
// The lobby proxies /<id>/ to that game's client, so the whole site is on one origin.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { gameEnv, ROOT, readyGames, start } from "./games.mjs";

const children = [];
let stopping = false;

function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    try {
      process.kill(-child.pid, "SIGTERM"); // the whole process group: npm, vite, wrangler
    } catch {
      // Already gone.
    }
  }
  process.exitCode = code;
}

function launch(command, options) {
  const child = start(command, { ...options, detached: true });
  child.on("close", (code) => stop(code ?? 0));
  children.push(child);
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => stop(0));

for (const game of readyGames) {
  if (!existsSync(join(ROOT, game.dir, "node_modules"))) {
    console.error(`${game.name} is not installed. Run "npm run setup" first.`);
    process.exit(1);
  }
}
for (const game of readyGames) {
  const options = { cwd: join(ROOT, game.dir), env: gameEnv(game, "/") };
  if (game.dev.server) launch(game.dev.server, options);
  launch(game.dev.client, options);
}
launch("npx vite apps/lobby");
