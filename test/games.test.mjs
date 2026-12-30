import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
  gameEnv,
  games,
  normalizeBase,
  otherGames,
  ROOT,
  readyGames,
  splitForBuild,
} from "../scripts/games.mjs";

test("game ids are unique and safe as a URL path", () => {
  assert.equal(new Set(games.map((g) => g.id)).size, games.length);
  for (const { id } of games) {
    assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(!["art", "assets"].includes(id), `${id} collides with the lobby's own files`);
  }
});

test("every game has cover art, and every ready game exists", () => {
  for (const { id } of games) {
    assert.ok(existsSync(join(ROOT, "apps/lobby/public/art", `${id}.svg`)), `art for ${id}`);
  }
  for (const g of readyGames) {
    assert.ok(existsSync(join(ROOT, g.dir, "package.json")), `${g.dir} (run npm run setup)`);
  }
});

test("every game has its own history key", () => {
  const keys = games.map((g) => g.historyKey);
  assert.ok(keys.every((k) => typeof k === "string" && k.endsWith(":history")));
  assert.equal(new Set(keys).size, keys.length);
});

test("dev ports are unique and leave 5173 to the lobby", () => {
  const ports = [5173, ...readyGames.map((g) => g.dev.port)];
  assert.equal(new Set(ports).size, ports.length);
});

test("normalizeBase always yields surrounding slashes", () => {
  assert.equal(normalizeBase(), "/");
  assert.equal(normalizeBase(""), "/");
  assert.equal(normalizeBase("game-lobby"), "/game-lobby/");
  assert.equal(normalizeBase("/game-lobby/"), "/game-lobby/");
});

test("the live site only opens games whose server address is known", () => {
  const list = [
    { id: "a", serverUrlEnv: "A_URL" },
    { id: "b", serverUrlEnv: "B_URL" },
    { id: "c" },
  ];
  const ids = (env) => {
    const { build, waiting } = splitForBuild(env, list);
    return [build.map((g) => g.id), waiting.map((g) => g.id)];
  };
  assert.deepEqual(ids({ REQUIRE_SERVER_URLS: "1", A_URL: "https://a" }), [["a", "c"], ["b"]]);
  assert.deepEqual(ids({}), [["a", "b", "c"], []]);
});

test("a game knows only the other games of the same site", () => {
  const { build } = splitForBuild({
    REQUIRE_SERVER_URLS: "1",
    COLOR_DICE_SERVER_URL: "https://cd",
  });
  assert.deepEqual(otherGames(build[0], "/", build), []);
  const [dice, trouble] = readyGames;
  assert.deepEqual(JSON.parse(gameEnv(dice, "/", [dice]).VITE_OTHER_GAMES), []);
  const env = { DOUBLE_TROUBLE_SERVER_URL: "https://dt.example" };
  assert.deepEqual(otherGames(dice, "/game-lobby/", readyGames, env), [
    {
      id: "double-trouble",
      name: "Double Trouble",
      url: "/game-lobby/double-trouble/",
      server: "https://dt.example",
      sessions: "doubleTrouble:sessions",
      min: 3,
      max: 8,
    },
  ]);
  assert.equal(otherGames(trouble, "/", readyGames, {})[0].server, "http://localhost:8787");
});
