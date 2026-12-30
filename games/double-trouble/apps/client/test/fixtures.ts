import type { ViewMessage } from "@dt/protocol";

export const CODE = "K7QF2";
export const TOKEN = "a".repeat(43);
export const SEAT = "a1b2c3d4";

/** A room before the game. */
export function makeView(version: number): ViewMessage {
  return {
    type: "view",
    version,
    code: CODE,
    room: {
      name: "Friday cards",
      listed: true,
      maxPlayers: 4,
      brutal: false,
      status: "lobby",
      joinLockedUntil: null,
    },
    seats: [
      {
        seatId: SEAT,
        name: "Andrew",
        host: true,
        kind: "human",
        online: true,
        away: false,
        left: false,
        record: { wins: 0, ties: 0, losses: 0 },
      },
    ],
    game: null,
    waiting: null,
    roundBreak: null,
    you: { seatId: SEAT, host: true, seat: null, bust: 0 },
  };
}
