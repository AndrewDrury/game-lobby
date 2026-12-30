import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** Every entry in games.json, including games that cannot be played yet. */
export const games = JSON.parse(readFileSync(new URL("../games.json", import.meta.url), "utf8"));

export const readyGames = games.filter((g) => g.status === "ready");

/**
 * Splits the ready games for a build. With REQUIRE_SERVER_URLS (the live site) a game whose server
 * address is not set yet stays "coming soon" there, however ready it is locally.
 */
export function splitForBuild(env = process.env, list = readyGames) {
  const waiting = env.REQUIRE_SERVER_URLS
    ? list.filter((g) => g.serverUrlEnv && !env[g.serverUrlEnv])
    : [];
  return { build: list.filter((g) => !waiting.includes(g)), waiting };
}

/** "/" or "/repo-name/": always starts and ends with a slash. */
export function normalizeBase(raw = "/") {
  const inner = raw.replace(/^\/+|\/+$/g, "");
  return inner === "" ? "/" : `/${inner}/`;
}

/** The other games of this site, for "play something else with the same table" (VITE_OTHER_GAMES). */
export function otherGames(game, siteBase, list, env = process.env) {
  return list
    .filter((g) => g.id !== game.id)
    .map((g) => ({
      id: g.id,
      name: g.name,
      url: `${siteBase}${g.id}/`,
      server: (g.serverUrlEnv && env[g.serverUrlEnv]) || g.dev.serverUrl,
      sessions: g.sessionsKey,
      ...g.seats,
    }));
}

/** Environment every game's build and dev client receives. `list`: the games of this site. */
export function gameEnv(game, siteBase, list = readyGames) {
  const env = {
    ...process.env,
    VITE_BASE: `${siteBase}${game.id}/`,
    VITE_LOBBY_URL: siteBase,
    VITE_OTHER_GAMES: JSON.stringify(otherGames(game, siteBase, list)),
  };
  const serverUrl = game.serverUrlEnv && process.env[game.serverUrlEnv];
  if (serverUrl) env.VITE_SERVER_URL = serverUrl;
  return env;
}

export function start(command, { cwd = ROOT, env = process.env, detached = false } = {}) {
  return spawn(command, { cwd, env, detached, shell: true, stdio: "inherit" });
}

export function run(command, options) {
  return new Promise((resolve, reject) => {
    const child = start(command, options);
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0 ? resolve() : reject(new Error(`"${command}" exited with code ${code}`)),
    );
  });
}
