import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHistory, readAll, totals } from "../apps/lobby/src/stats.ts";

const entry = (over = {}) => ({ code: "K7QF2", game: 1, result: "W", at: 1000, ...over });

test("keeps valid games and skips malformed ones", () => {
  const raw = JSON.stringify([
    entry({ myScore: 41, opponents: [{ name: "Ana", score: 30, cat: "x" }, { name: 5 }] }),
    entry(), // same room and game number
    entry({ game: 2, result: undefined, won: false }),
    entry({ game: 3, result: "X" }),
    entry({ game: 4, at: 1e99 }),
    entry({ game: 5, at: "soon" }),
    null,
    "text",
  ]);
  assert.deepEqual(parseHistory("color-dice", raw), [
    {
      gameId: "color-dice",
      code: "K7QF2",
      game: 1,
      result: "W",
      at: 1000,
      myScore: 41,
      opponents: [{ name: "Ana", score: 30 }],
    },
    { gameId: "color-dice", code: "K7QF2", game: 2, result: "L", at: 1000, opponents: [] },
  ]);
});

test("corrupt, missing or blocked storage counts as no games", () => {
  for (const raw of [null, "", "{", "{}", "7"]) assert.deepEqual(parseHistory("a", raw), []);
  const blocked = () => {
    throw new Error("SecurityError");
  };
  assert.deepEqual(readAll([{ id: "a", historyKey: "a:history" }], blocked), []);
});

test("combines all games, newest first, and totals them", () => {
  const store = {
    "a:history": JSON.stringify([entry({ at: 1, myScore: -5 }), entry({ game: 2, at: 9 })]),
    "b:history": JSON.stringify([entry({ at: 5, result: "T" }), entry({ game: 2, result: "L" })]),
  };
  const games = ["a", "b"].map((id) => ({ id, historyKey: `${id}:history` }));
  const played = readAll(games, (k) => store[k] ?? null);
  assert.deepEqual(
    played.map((g) => g.at),
    [1000, 9, 5, 1],
  );
  assert.deepEqual(totals(played), {
    played: 4,
    wins: 2,
    ties: 1,
    losses: 1,
    winPercent: 50,
    bestScore: -5,
  });
  assert.equal(totals([]).winPercent, 0);
});
