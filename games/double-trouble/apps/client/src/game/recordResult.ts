/** Writes a finished game to this device's history (once: a room code and game number are unique). */
import type { ViewMessage } from "@dt/protocol";
import { recordGame } from "../history";
import { DEMO_CODE, tablePlayers, tieInfo } from "./model";

export function recordResult(view: ViewMessage): void {
  const me = view.you.seat;
  const mine = view.seats.find((s) => s.seatId === view.you.seatId);
  if (view.code === DEMO_CODE || view.game?.phase !== "GAME_OVER" || me === null || !mine) return;
  const { winnerSeats, tie } = tieInfo(view);
  const players = tablePlayers(view);
  recordGame({
    code: view.code,
    game: mine.record.wins + mine.record.ties + mine.record.losses,
    result: !winnerSeats.includes(me) ? "L" : tie ? "T" : "W",
    at: Date.now(),
    opponents: players
      .filter((p) => p.seat !== me)
      .map((p) => {
        const seat = view.seats.find((s) => s.seatId === p.seatId);
        return {
          name: seat?.name ?? "",
          colour: seat?.profile?.color ?? ("slate" as const),
          cat: seat?.profile?.cat ?? ("mad-cat" as const),
          score: p.total,
        };
      })
      .filter((p) => p.name.length > 0),
    myScore: players[me]?.total,
    players: players.length,
  });
}
