/**
 * When the game waits for someone who is not there. It never stops for good: if the person whose
 * decision it is stays away for ABSENT_MS, the server makes the safe choice for them.
 * Presence is derived from sockets, never stored.
 */
import { type GameState, pendingSeat } from "@dt/engine";
import { ABSENT_MS } from "@dt/protocol";
import { isOnline } from "./room-lobby-ops";
import type { RoomMeta, SeatRecord } from "./room-store";

export interface Waiting {
  seat: SeatRecord;
  /** Epoch ms when the server decides for them. */
  until: number;
}

/** The absent person the game is waiting for, or null. */
export function waitingFor(
  meta: RoomMeta,
  seats: SeatRecord[],
  sockets: WebSocket[],
  state: GameState | null,
): Waiting | null {
  if (!state || meta.status !== "playing") return null;
  const index = pendingSeat(state);
  if (index === null) return null;
  const seat = seats.find((s) => s.seatIndex === index);
  if (!seat || seat.kind === "cpu" || seat.left || isOnline(sockets, seat.seatId)) return null;
  return { seat, until: Math.max(seat.lastSeenAt, meta.stepAt ?? 0) + ABSENT_MS };
}
