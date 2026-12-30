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

/** Environment every game's build and dev client receives. */
export function gameEnv(game, siteBase) {
  const env = { ...process.env, VITE_BASE: `${siteBase}${game.id}/`, VITE_LOBBY_URL: siteBase };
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
