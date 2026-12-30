/**
 * When the game waits for someone who is not there. It never stops for good: if the person whose
 * decision it is stays away for ABSENT_MS, or sits there doing nothing for IDLE_MS while other
 * people wait, the server makes the safe choice for them.
 * Presence is derived from sockets, never stored.
 */
import { type GameState, pendingSeat } from "@dt/engine";
import { ABSENT_MS, IDLE_MS } from "@dt/protocol";
import { isOnline } from "./room-lobby-ops";
import type { RoomMeta, SeatRecord } from "./room-store";

export interface Waiting {
  seat: SeatRecord;
  /** Epoch ms when the server decides for them. */
  until: number;
  /** Connected, but doing nothing. */
  idle: boolean;
}

/** The person the game is waiting for and until when, or null while it waits for nobody or forever. */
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
  if (!seat || seat.kind === "cpu" || seat.left) return null;
  const since = meta.stepAt ?? 0;
  if (!isOnline(sockets, seat.seatId))
    return { seat, until: Math.max(seat.lastSeenAt, since) + ABSENT_MS, idle: false };
  // Alone with computer players you may think as long as you like.
  const others = seats.some((s) => s !== seat && s.kind === "human" && isOnline(sockets, s.seatId));
  return others ? { seat, until: since + IDLE_MS, idle: true } : null;
}
