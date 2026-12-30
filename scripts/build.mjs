// Builds the whole site into dist/: the lobby at the root, each ready game at /<id>/.
// SITE_BASE is the path the site is served from ("/" by default, "/repo-name/" on Pages).
import { cpSync, existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { gameEnv, normalizeBase, ROOT, run, splitForBuild } from "./games.mjs";

const base = normalizeBase(process.env.SITE_BASE);
const dist = join(ROOT, "dist");

const { build, waiting } = splitForBuild();
for (const g of waiting) {
  console.log(`${g.name}: ${g.serverUrlEnv} is not set, so the lobby shows it as "coming soon"`);
}

rmSync(dist, { recursive: true, force: true });
await run("npx vite build apps/lobby --outDir ../../dist", {
  env: { ...process.env, VITE_BASE: base, VITE_SOON: waiting.map((g) => g.id).join(",") },
});

for (const game of build) {
  const cwd = join(ROOT, game.dir);
  console.log(`\n== ${game.name}`);
  if (!existsSync(join(cwd, "node_modules"))) throw new Error(`Run "npm run setup" first`);
  await run(game.build.command, { cwd, env: gameEnv(game, base, build) });
  const target = join(dist, game.id);
  cpSync(join(cwd, game.build.output), target, { recursive: true });
  // A game that ignores VITE_BASE would load its scripts from the lobby's path and show blank.
  if (!readFileSync(join(target, "index.html"), "utf8").includes(`"${base}${game.id}/`)) {
    throw new Error(`${game.id}: built index.html does not use the base path ${base}${game.id}/`);
  }
}
console.log(`\nSite built in dist/ for ${base}`);
