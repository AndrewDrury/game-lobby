/** Turns what is new in a view into sound and haptic moments. */
import type { GameEvent } from "@dt/engine";
import type { ViewMessage } from "@dt/protocol";
import { feedback, type Moment } from "../fx/feedback";
import { myDecision } from "./model";

/** A view gap larger than this is a resync (reconnect), not a live step. */
export const RESYNC_GAP = 30;

/** First load, other game, stale/duplicate version, or a big gap: show it, don't announce it. */
export function isResync(prev: ViewMessage | null, next: ViewMessage): boolean {
  return (
    !prev ||
    prev.code !== next.code ||
    next.version <= prev.version ||
    next.version - prev.version > RESYNC_GAP
  );
}

const lastN = (v: ViewMessage): number => v.game?.events[v.game.events.length - 1]?.n ?? 0;

/** Events in `next` that `prev` did not have. Counting starts again with a rematch. */
export function newEvents(prev: ViewMessage, next: ViewMessage): GameEvent[] {
  const events = next.game?.events ?? [];
  const seen = lastN(prev);
  return seen > lastN(next) ? [...events] : events.filter((e) => e.n > seen);
}

function momentOf(e: GameEvent, me: number | null): Moment | null {
  switch (e.type) {
    case "draw":
      return e.seat === me ? "myDraw" : "draw";
    case "stay":
      return "stay";
    case "bust":
    case "wipe":
      return e.seat === me ? "myBust" : "bust";
    case "steal":
    case "discard":
    case "swap":
    case "attack":
      return "action";
    case "bonus":
      return "bonus";
    default:
      return null;
  }
}

/** Each moment at most once per view, in the order the events happened. */
export function moments(prev: ViewMessage | null, next: ViewMessage): Moment[] {
  if (!prev || isResync(prev, next)) return [];
  const out = new Set<Moment>();
  for (const e of newEvents(prev, next)) {
    const m = momentOf(e, next.you.seat);
    if (m) out.add(m);
  }
  const mine = myDecision(next);
  if (mine && myDecision(prev)?.kind !== mine.kind) out.add("yourTurn");
  return [...out];
}

export function playMoments(list: readonly Moment[]): void {
  for (const m of list) feedback(m);
}
