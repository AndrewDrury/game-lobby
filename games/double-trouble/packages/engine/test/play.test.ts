import { existsSync, readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  BONUS_POINTS,
  CARDS,
  type Command,
  canAdvance,
  cpuCommand,
  createGame,
  DEFAULT_RULES,
  type Decision,
  FOUR_FLIPS,
  fromJSON,
  fullDeck,
  type GameState,
  isLegalLine,
  markSeatLeft,
  pendingSeat,
  publicView,
  safeCommand,
  startNextRound,
  TARGET_SCORE,
  toJSON,
} from "../src/index";
import { allCards, seeded, table } from "./helpers";

const FULL = fullDeck().sort();

function anyCommand(d: Decision, rng: (n: number) => number): Command {
  const one = <T>(list: T[]): T => list[rng(list.length)] as T;
  switch (d.kind) {
    case "turn":
      return { type: d.canStay && rng(3) === 0 ? "stay" : "hit" };
    case "target":
      return { type: "target", seat: one(d.seats) };
    case "bonus":
      return { type: "bonus", seat: one([null, ...d.seats]) };
    case "swap": {
      const a = one(d.cards);
      return { type: "swap", a, b: one(d.cards.filter((c) => c.seat !== a.seat)) };
    }
    default:
      return { type: "card", ...one(d.cards) };
  }
}

function check(s: GameState): void {
  expect(allCards(s)).toEqual(FULL); // no card is lost or doubled
  for (const p of s.players) if (p.status !== "busted") expect(isLegalLine(p.line)).toBe(true);
  if (s.pending) expect(s.players[s.pending.seat]?.left).toBe(false);
}

type Chooser = (s: GameState, seat: number) => Command;

function playGame(s0: GameState, rng: (n: number) => number, choose: Chooser, rounds: number) {
  let s = s0;
  for (let i = 0; s.phase !== "GAME_OVER" && s.round <= rounds; i++) {
    if (i > 50_000) throw new Error("endless game");
    const step = s.step;
    if (s.phase === "ROUND_END") s = startNextRound(s);
    else if (canAdvance(s)) s = advance(s, rng);
    else {
      const seat = pendingSeat(s) as number;
      const r = applyCommand(s, seat, choose(s, seat), rng);
      if (!r.ok) throw new Error(`${r.error.code} ${r.error.reason}`);
      s = r.state;
    }
    expect(s.step).toBeGreaterThan(step);
    check(s);
  }
  return s;
}

describe("whole games", () => {
  it("random legal play never breaks the table", () => {
    fc.assert(
      fc.property(
        fc.integer(),
        fc.integer({ min: 2, max: 18 }),
        fc.boolean(),
        (seed, n, brutal) => {
          const rng = seeded(seed);
          playGame(
            createGame(n, { rng, rules: { brutal } }),
            rng,
            (s) => anyCommand(s.pending as Decision, rng),
            6,
          );
        },
      ),
      { numRuns: 60 },
    );
  });

  it("computer players finish a game and never choose something illegal", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const rng = seeded(seed);
      const rand = () => rng(1000) / 1000;
      const brutal = seed % 5 === 0;
      const s = playGame(
        createGame(3 + (seed % 6), { rng, rules: { brutal } }),
        rng,
        (x, seat) => cpuCommand(x, seat, rand),
        200,
      );
      expect(s.phase).toBe("GAME_OVER");
      expect(s.winners).toHaveLength(1);
      const best = Math.max(...s.players.map((p) => p.total));
      expect(s.players[s.winners[0] as number]?.total).toBe(best);
      expect(best).toBeGreaterThanOrEqual(TARGET_SCORE);
      // Totals are the sum of the rounds.
      s.players.forEach((p, i) => {
        expect(s.history.reduce((t, r) => t + (r[i] ?? 0), 0)).toBe(p.total);
      });
    }
  });

  it("computer players do not depend on the order of the deck", () => {
    for (let seed = 1; seed <= 20; seed++) {
      let s = createGame(4, { rng: seeded(seed) });
      const rng = seeded(seed);
      for (let i = 0; i < 40 && s.phase === "PLAYING"; i++) {
        if (canAdvance(s)) s = advance(s, rng);
        else {
          const seat = pendingSeat(s) as number;
          const other = { ...s, deck: [...s.deck].reverse() };
          const c = cpuCommand(s, seat, () => 0.5);
          expect(cpuCommand(other, seat, () => 0.5)).toEqual(c);
          const r = applyCommand(s, seat, c, rng);
          if (r.ok) s = r.state;
        }
      }
    }
  });

  it("beats players who always draw", () => {
    let wins = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const rng = seeded(seed);
      const rand = () => rng(1000) / 1000;
      const s = playGame(
        createGame(3, { rng }),
        rng,
        (x, seat) => {
          const d = x.pending as Decision;
          return seat === 0 || d.kind !== "turn" ? cpuCommand(x, seat, rand) : { type: "hit" };
        },
        200,
      );
      if (s.winners[0] === 0) wins += 1;
    }
    expect(wins).toBeGreaterThan(14);
  });

  it("goes on when players leave at any moment, and ends when one is left", () => {
    fc.assert(
      fc.property(
        fc.integer(),
        fc.integer({ min: 3, max: 6 }),
        fc.integer({ min: 0, max: 60 }),
        (seed, n, at) => {
          const rng = seeded(seed);
          let s = createGame(n, { rng });
          let i = 0;
          const leavers = Array.from({ length: n - 1 }, (_, k) => (seed + k + n * 1000000000) % n);
          let next = 0;
          for (; s.phase !== "GAME_OVER" && i < 600; i++) {
            if (i > 0 && i % (at + 1) === 0 && next < leavers.length) {
              s = markSeatLeft(s, Math.abs(leavers[next++] as number), rng);
            } else if (s.phase === "ROUND_END") s = startNextRound(s);
            else if (canAdvance(s)) s = advance(s, rng);
            else {
              const seat = pendingSeat(s) as number;
              const r = applyCommand(s, seat, anyCommand(s.pending as Decision, rng), rng);
              if (!r.ok) throw new Error(r.error.reason);
              s = r.state;
            }
            if (s.phase !== "GAME_OVER") check(s);
          }
          for (const w of s.winners) expect(s.players[w]?.left).toBe(false);
        },
      ),
      { numRuns: 80 },
    );
  });
});

describe("commands and state", () => {
  it("refuses the wrong player, the wrong command and the wrong moment", () => {
    const s = table({ lines: [[5], [9], [12]] });
    const rng = seeded(1);
    expect(applyCommand(s, 1, { type: "hit" }, rng)).toMatchObject({
      error: { code: "E_NOT_YOUR_TURN" },
    });
    expect(applyCommand(s, 0, { type: "target", seat: 1 }, rng)).toMatchObject({
      error: { code: "E_ILLEGAL_MOVE" },
    });
    const over = markSeatLeft(markSeatLeft(s, 1, rng), 2, rng);
    expect([over.phase, over.winners]).toEqual(["GAME_OVER", [0]]);
    expect(applyCommand(over, 0, { type: "hit" }, rng)).toMatchObject({
      error: { code: "E_WRONG_PHASE" },
    });
  });

  it("never changes the state it is given and survives JSON", () => {
    const s = table({ lines: [[5], [9], [12]], deck: ["Four", 1, 2, 3, 4] });
    const before = toJSON(s);
    applyCommand(s, 0, { type: "hit" }, seeded(1));
    markSeatLeft(s, 0, seeded(1));
    expect(toJSON(s)).toBe(before);
    expect(fromJSON(before)).toEqual(s);
  });

  it("the safe choice stays, or draws when it must", () => {
    expect(safeCommand(table({ lines: [[5], [9], [12]] }), 0)).toEqual({ type: "stay" });
    expect(safeCommand(table({ lines: [[0, 5], [9], [12]] }), 0)).toEqual({ type: "hit" });
  });

  it("the public view hides the deck", () => {
    const s = createGame(3, { rng: seeded(3) });
    const v = publicView(s) as Record<string, unknown>;
    expect(v.deckCount).toBe(108);
    expect(v).not.toHaveProperty("deck");
    expect(v).not.toHaveProperty("discard");
    expect(v).not.toHaveProperty("tasks");
  });
});

/** The spec lives in the lobby repository; the check is skipped when the game is on its own. */
const spec = new URL("../../../../../docs/double-trouble/rules.json", import.meta.url);
describe.skipIf(!existsSync(spec))("config matches rules.json", () => {
  it("deck, constants and defaults", () => {
    const j = JSON.parse(readFileSync(spec, "utf8"));
    const cards = j.deck.cards.map((c: Record<string, unknown>) => [
      c.id,
      {
        kind: c.kind,
        count: c.count,
        ...(c.kind === "number" ? { rank: c.rank } : {}),
        ...(c.op === "subtract" ? { minus: c.value } : {}),
      },
    ]);
    expect(CARDS).toEqual(Object.fromEntries(cards));
    expect([BONUS_POINTS, TARGET_SCORE, FOUR_FLIPS]).toEqual([
      j.constants.bonusPoints,
      j.constants.targetScore,
      j.constants.flipFourCards,
    ]);
    const { brutal, ...rest } = DEFAULT_RULES;
    expect(brutal).toBe(j.options.brutalMode.default);
    for (const [name, value] of Object.entries(rest)) expect(value).toBe(j.defaults[name].value);
  });
});
