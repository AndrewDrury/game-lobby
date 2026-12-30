import {
  advance,
  applyCommand,
  canAdvance,
  cpuCommand,
  createGame,
  type GameState,
  pendingSeat,
  publicView,
  startNextRound,
} from "@dt/engine";
import { describe, expect, it } from "vitest";
import type { z } from "zod";
import { ErrorMessageSchema, type ViewMessage, ViewMessageSchema } from "../src";

// Compile-time: every ViewMessage value is accepted by the schema's input type.
type Assignable<A, B> = A extends B ? true : false;
const _compat: Assignable<ViewMessage, z.input<typeof ViewMessageSchema>> = true;
void _compat;

const IDS = ["a1b2c3d4", "e5f6g7h8", "i9j0k1l2"];

function viewOf(s: GameState | null): ViewMessage {
  const table = s ? publicView(s) : null;
  return {
    type: "view",
    version: 42,
    code: "K7QF2",
    room: {
      name: "Friday cards",
      listed: true,
      maxPlayers: 4,
      brutal: false,
      status: s ? "playing" : "lobby",
      joinLockedUntil: null,
    },
    seats: IDS.map((seatId, i) => ({
      seatId,
      name: `Player ${i}`,
      host: i === 0,
      kind: i === 2 ? "cpu" : "human",
      online: i === 0,
      away: false,
      left: false,
      record: { wins: 0, ties: 0, losses: 0 },
    })),
    game: table && {
      ...table,
      players: table.players.map((p, i) => ({ ...p, seatId: IDS[i] as string })),
    },
    waiting: null,
    roundBreak: s?.phase === "ROUND_END" ? { ready: [], ms: 5000 } : null,
    you: { seatId: "a1b2c3d4", host: true, seat: s ? 0 : null, bust: 0 },
  };
}

describe("ViewMessageSchema", () => {
  it("accepts a lobby view", () => {
    expect(ViewMessageSchema.safeParse(viewOf(null)).success).toBe(true);
  });

  it("accepts every view of whole games, normal and brutal", () => {
    for (const brutal of [false, true]) {
      let seed = 11;
      const rng = (n: number) => {
        seed = (seed * 48271) % 2147483647;
        return seed % n;
      };
      let s = createGame(3, { rng, rules: { brutal } });
      for (let i = 0; i < 2000 && s.phase !== "GAME_OVER"; i++) {
        const seat = pendingSeat(s);
        if (s.phase === "ROUND_END") s = startNextRound(s);
        else if (canAdvance(s)) s = advance(s, rng);
        else if (seat !== null) {
          const r = applyCommand(
            s,
            seat,
            cpuCommand(s, seat, () => 0.5),
            rng,
          );
          if (r.ok) s = r.state;
        }
        const parsed = ViewMessageSchema.safeParse(viewOf(s));
        expect(parsed.error?.issues ?? []).toEqual([]);
      }
      expect(s.phase).toBe("GAME_OVER");
    }
  });

  it("rejects extra fields: the deck can never slip through", () => {
    const v = viewOf(createGame(3, { rng: () => 0 }));
    expect(ViewMessageSchema.safeParse({ ...v, token: "x" }).success).toBe(false);
    expect(ViewMessageSchema.safeParse({ ...v, game: { ...v.game, deck: [] } }).success).toBe(
      false,
    );
  });
});

describe("ErrorMessageSchema", () => {
  it("names the failed command", () => {
    const e = { type: "error", code: "E_ILLEGAL_MOVE", command: "play", reason: "cannot stay" };
    expect(ErrorMessageSchema.safeParse(e).success).toBe(true);
    expect(ErrorMessageSchema.safeParse({ ...e, command: "roll" }).success).toBe(false);
  });
});
