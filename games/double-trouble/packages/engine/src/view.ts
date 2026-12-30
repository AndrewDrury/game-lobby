import type { CardKey } from "./config";

import { bustChance } from "./cpu";
import { lineScore } from "./score";
import type { GameState, PlayerState } from "./types";

/** A Flip Four or Just One More that is still going on. */
export interface Running {
  kind: "one" | "four";
  seat: number;
  /** Cards still to come. */
  left: number;
  /** Cards waiting until the flips are done. */
  aside: CardKey[];
}

export interface PublicPlayer extends PlayerState {
  /** Worth of the line right now (0 once busted). */
  points: number;
}

/** Everything the table can see: all of the state except the order (and content) of the piles. */
export function publicView(s: GameState) {
  const running: Running[] = [];
  for (const t of s.tasks) {
    if (t.t === "four") {
      running.push({ kind: "four", seat: t.seat, left: t.left, aside: [...t.aside] });
    } else if (t.t === "aside") {
      running.push({ kind: "four", seat: t.seat, left: 0, aside: [...t.cards] });
    } else if (t.t === "one") {
      running.push({ kind: "one", seat: t.seat, left: t.drawn ? 0 : 1, aside: [] });
    }
  }
  const top = s.tasks.at(-1);
  // The card everybody is looking at: being chosen for, or about to take effect.
  const card =
    s.pending && "card" in s.pending
      ? s.pending.card
      : top?.t === "resolve"
        ? top.card
        : top?.t === "take"
          ? ("steal" as const)
          : null;
  return {
    phase: s.phase,
    brutal: s.rules.brutal,
    step: s.step,
    round: s.round,
    dealer: s.dealer,
    dealing: s.phase === "PLAYING" && s.tasks[0]?.t === "deal",
    turn: s.turn,
    deckCount: s.deck.length,
    discardCount: s.discard.length,
    players: s.players.map(
      (p): PublicPlayer => ({
        status: p.status,
        line: [...p.line],
        after: [...p.after],
        total: p.total,
        left: p.left,
        points: p.status === "busted" ? 0 : lineScore(p.line, s.rules),
      }),
    ),
    pending: s.pending,
    card,
    running,
    events: s.events,
    result: s.result,
    history: s.history.slice(-100),
    winners: s.winners,
  };
}
export type PublicGame = ReturnType<typeof publicView>;

/** Chance (0–100) that the next card busts this player, from cards everybody has seen. */
export function bustPercent(s: GameState, seat: number): number {
  const p = s.players[seat];
  return p && p.status !== "busted" ? Math.round(bustChance(s, p.line) * 100) : 0;
}
