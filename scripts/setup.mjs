// One-time (and after-pull) setup: fetch game submodules, install every game's dependencies,
// and create the git-ignored local server settings from each game's example file.
import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT, readyGames, run } from "./games.mjs";

await run("git submodule update --init");
for (const game of readyGames) {
  const cwd = join(ROOT, game.dir);
  console.log(`\n== ${game.name}`);
  await run("npm ci", { cwd });
  if (!game.devVars) continue;
  const target = join(cwd, game.devVars);
  if (!existsSync(target)) copyFileSync(`${target}.example`, target);
}
