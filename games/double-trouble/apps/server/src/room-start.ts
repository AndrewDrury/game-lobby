/**
 * Lobby → playing transition, shared by the host's Start and the auto-start that fires when the
 * last seat fills. Callers run inside the room's serial queue, so a racing Start + join can start
 * the game at most once (the loser sees "playing"). CPU seats are created here too.
 */
import { createGame, toJSON } from "@dt/engine";
import {
  DEFAULT_PROFILE_CAT,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PROFILE_CATS,
  PROFILE_COLORS,
} from "@dt/protocol";
import { newSeatId, randomInt } from "./crypto";
import { fail, type OpResult, ok, sameName, takenColors } from "./room-lobby-ops";
import type { RoomMeta, SeatRecord } from "./room-store";
import { takeStack } from "./test-hooks";

export const MAX_CPUS = MAX_PLAYERS - 1;

const CPU_NAMES = [
  "Mochi",
  "Pixel",
  "Biscuit",
  "Nova",
  "Pebble",
  "Mango",
  "Luna",
  "Poppy",
  "Noodle",
  "Gizmo",
  "Coco",
  "Ziggy",
] as const;

const pick = <T>(list: readonly T[], fallback: T): T => list[randomInt(list.length)] ?? fallback;

/** A new CPU seat with a free name and colour. It has no token, so nobody can log in as it. */
export function cpuSeat(seats: readonly SeatRecord[], now: number): SeatRecord {
  const free = CPU_NAMES.filter((n) => !seats.some((s) => sameName(s.name, n)));
  const taken = takenColors([...seats]);
  return {
    seatId: newSeatId(),
    name: free.length > 0 ? pick(free, "CPU") : `CPU ${seats.length + 1}`,
    joinOrder: Math.max(0, ...seats.map((s) => s.joinOrder)) + 1,
    host: false,
    seatIndex: null,
    tokenHash: "",
    away: false,
    lastSeenAt: now,
    kind: "cpu",
    profile: {
      color: pick(
        PROFILE_COLORS.filter((c) => !taken.includes(c)),
        "slate",
      ),
      cat: pick(
        PROFILE_CATS.filter((c) => !seats.some((s) => s.profile?.cat === c)),
        DEFAULT_PROFILE_CAT,
      ),
    },
  };
}

export interface Started {
  seats: SeatRecord[];
  state: string;
}

/** Seats the players by join order, deals the first round and flips `meta` to playing. */
export async function startLobbyGame(
  env: { ALLOW_TEST_HOOKS?: string },
  storage: DurableObjectStorage,
  meta: RoomMeta,
  seats: SeatRecord[],
  now: number,
): Promise<OpResult<Started>> {
  // Seats that left before a rematch are gone for good.
  const ordered = seats.filter((s) => s.left !== true).sort((a, b) => a.joinOrder - b.joinOrder);
  if (ordered.length < MIN_PLAYERS || ordered.length > MAX_PLAYERS) {
    return fail(422, "E_PLAYER_COUNT");
  }
  ordered.forEach((s, i) => {
    s.seatIndex = i;
  });
  const stack = await takeStack(env, storage);
  const state = createGame(ordered.length, {
    rng: randomInt,
    rules: { brutal: meta.brutal === true },
    // Scripted games start at the host; otherwise the first dealer is random.
    ...(stack.length > 0 ? { stack, dealer: ordered.length - 1 } : {}),
  });
  meta.status = "playing";
  meta.finishedAt = null;
  meta.stepAt = now;
  meta.ready = [];
  return ok({ seats: ordered, state: toJSON(state) });
}
