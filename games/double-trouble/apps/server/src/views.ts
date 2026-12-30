/**
 * Per-socket views. Every field is copied from an allow-list: password hashes, token hashes and
 * the order of the deck never reach a socket. The game part comes only from `publicView`.
 */
import { bustPercent, type GameState, publicView } from "@dt/engine";
import {
  defaultProfile,
  ROUND_BREAK_MS,
  type ViewGame,
  type ViewMessage,
  type ViewSeat,
} from "@dt/protocol";
import { waitingFor } from "./pause";
import { byJoinOrder, isOnline, seatIdOf } from "./room-lobby-ops";
import type { RoomMeta, SeatRecord } from "./room-store";

function viewSeats(seats: SeatRecord[], sockets: WebSocket[]): ViewSeat[] {
  return byJoinOrder(seats).map((s) => ({
    seatId: s.seatId,
    name: s.name,
    host: s.host,
    kind: s.kind,
    online: s.kind === "cpu" || isOnline(sockets, s.seatId),
    away: s.away,
    left: s.left === true,
    profile: s.profile ?? defaultProfile(s.joinOrder),
    record: {
      wins: s.record?.wins ?? 0,
      ties: s.record?.ties ?? 0,
      losses: s.record?.losses ?? 0,
    },
  }));
}

function viewGame(state: GameState, seats: SeatRecord[]): ViewGame {
  const table = publicView(state);
  const ids = new Map(seats.map((s) => [s.seatIndex, s.seatId]));
  return {
    ...table,
    players: table.players.map((p, i) => ({ ...p, seatId: ids.get(i) ?? "" })),
  };
}

/** The view for one seat. `state` is null before the game starts. */
export function buildView(
  meta: RoomMeta,
  seats: SeatRecord[],
  state: GameState | null,
  seat: SeatRecord,
  sockets: WebSocket[],
  now: number,
): ViewMessage {
  const waiting = waitingFor(meta, seats, sockets, state);
  return {
    type: "view",
    version: meta.version,
    code: meta.code,
    room: {
      name: meta.roomName,
      listed: meta.listed,
      maxPlayers: meta.maxPlayers,
      brutal: meta.brutal === true,
      status: meta.status,
      // Lockout warnings are for the host only.
      joinLockedUntil: seat.host ? meta.joinLockedUntil : null,
    },
    seats: viewSeats(seats, sockets),
    game: state ? viewGame(state, seats) : null,
    // Durations, not times: the clocks of the players' devices are not to be trusted.
    waiting: waiting && {
      seatId: waiting.seat.seatId,
      ms: Math.max(0, waiting.until - now),
      idle: waiting.idle,
    },
    roundBreak:
      state?.phase === "ROUND_END"
        ? {
            ready: [...(meta.ready ?? [])],
            ms: Math.max(0, (meta.stepAt ?? now) + ROUND_BREAK_MS - now),
          }
        : null,
    you: {
      seatId: seat.seatId,
      host: seat.host,
      seat: state ? seat.seatIndex : null,
      bust: state && seat.seatIndex !== null ? bustPercent(state, seat.seatIndex) : 0,
    },
  };
}

/** Sends each open, authenticated socket the view for its own seat only. */
export function broadcastViews(
  sockets: WebSocket[],
  meta: RoomMeta,
  seats: SeatRecord[],
  state: GameState | null,
  now: number,
): void {
  for (const ws of sockets) {
    if (ws.readyState !== WebSocket.OPEN) continue;
    const seatId = seatIdOf(ws);
    const seat = seatId === null ? undefined : seats.find((s) => s.seatId === seatId);
    if (!seat) continue;
    try {
      ws.send(JSON.stringify(buildView(meta, seats, state, seat, sockets, now)));
    } catch {
      // socket is closing; ignore
    }
  }
}
