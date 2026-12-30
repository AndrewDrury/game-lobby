/** The move log: one short line per engine event, grouped by round. */
import { cardDef, type GameEvent } from "@dt/engine";
import type { ViewMessage } from "@dt/protocol";
import { joinNames, t, tn } from "../i18n";
import { cardName, seatName, signed, statusText } from "./model";

export interface LogLine {
  n: number;
  /** Whose line it is; null for the table. */
  seat: number | null;
  text: string;
  tone: "round" | "good" | "bad" | "plain";
}

export function eventText(view: ViewMessage, e: GameEvent): string | null {
  const name = "seat" in e ? seatName(view, e.seat) : "";
  switch (e.type) {
    case "round":
      return t("log.round", { n: e.round });
    case "draw":
      return t(e.via === "deal" && cardDef(e.card).kind === "number" ? "log.deal" : "log.draw", {
        name,
        card: cardName(e.card),
      });
    case "stay":
      return t(e.forced ? "log.forced" : "log.stay", { name, points: signed(e.points) });
    case "bust":
      return t("log.bust", { name, card: cardName(e.card) });
    case "wipe":
      return e.count > 0 ? tn("log.wipe", e.count, { name }) : null;
    case "play":
      // "Steal" for yourself: the next line says which card.
      if (e.seat === e.target && e.card === "steal") return null;
      return e.seat === e.target
        ? t("log.playSelf", { name, card: cardName(e.card) })
        : t("log.play", { name, card: cardName(e.card), target: seatName(view, e.target) });
    case "steal":
      return t("log.steal", { name, card: cardName(e.card), from: seatName(view, e.from) });
    case "discard":
      return t("log.discard", { name, card: cardName(e.card), from: seatName(view, e.from) });
    case "swap":
      return t("log.swap", {
        name,
        a: cardName(e.a.card),
        from: seatName(view, e.a.seat),
        b: cardName(e.b.card),
        to: seatName(view, e.b.seat),
      });
    case "fizzle":
      return t("log.fizzle", { card: cardName(e.card) });
    case "reshuffle":
      return t("log.reshuffle");
    case "bonus":
      return t("log.bonus", { name });
    case "attack":
      return t("log.attack", { name, target: seatName(view, e.target) });
    case "score":
      return t("log.score", {
        scores: e.scores.map((s, i) => `${seatName(view, i)} ${signed(s)}`).join(" · "),
      });
    case "win":
      return tn("log.win", e.seats.length, {
        names: joinNames(e.seats.map((s) => seatName(view, s))),
      });
    case "left":
      return t("away.left", { name });
  }
}

const BAD: readonly GameEvent["type"][] = ["bust", "wipe", "attack"];
const GOOD: readonly GameEvent["type"][] = ["bonus", "win"];

/** Oldest first. */
export function logLines(view: ViewMessage): LogLine[] {
  return (view.game?.events ?? []).flatMap((e) => {
    // Who won is for the reveal to tell.
    if (e.type === "win") return [];
    const text = eventText(view, e);
    if (text === null) return [];
    const tone =
      e.type === "round"
        ? "round"
        : BAD.includes(e.type)
          ? "bad"
          : GOOD.includes(e.type)
            ? "good"
            : "plain";
    return [{ n: e.n, seat: "seat" in e ? e.seat : null, text, tone } satisfies LogLine];
  });
}

/** What just happened, for the middle of the table and for screen readers. */
export function lastLine(view: ViewMessage): string {
  const lines = logLines(view).filter((l) => l.tone !== "round");
  return lines[lines.length - 1]?.text ?? "";
}

/** The line next to the big card: it always belongs to the card that is shown. */
export function stageText(view: ViewMessage): string {
  const g = view.game;
  const last = [...(g?.events ?? [])].reverse().find((e) => e.type !== "score" && e.type !== "win");
  if (last?.type === "round") return "";
  // A card that was set aside comes back later: then the news is who decides about it.
  if (g?.card && !(last?.type === "draw" && last.card === g.card)) return statusText(view);
  return last ? (eventText(view, last) ?? "") : "";
}

/**
 * What somebody else did to you since your last own move: "Luna swapped your 11 for Wipeout 7: you
 * lost 1 card". It stays until you act again, because it can happen while you look away.
 */
export function hitText(view: ViewMessage): string | null {
  const g = view.game;
  const me = view.you.seat;
  if (g?.phase !== "PLAYING" || me === null) return null;
  let cause: string | null = null;
  let effect: string | null = null;
  for (const e of g.events) {
    const own =
      e.type === "round" ||
      ("seat" in e &&
        e.seat === me &&
        ((e.type === "draw" && e.via === "hit") || (e.type === "stay" && !e.forced)));
    const next = own ? null : causeText(view, e, me);
    if (own || next) {
      cause = next;
      effect = null;
    } else if (cause && "seat" in e && e.seat === me) {
      if (e.type === "bust") effect = t("hit.bust");
      if (e.type === "wipe" && e.count > 0) effect = tn("hit.wipe", e.count);
    }
  }
  return cause && [cause, effect].filter(Boolean).join(": ");
}

function causeText(view: ViewMessage, e: GameEvent, me: number): string | null {
  if (!("seat" in e) || e.seat === me) return null;
  const name = seatName(view, e.seat);
  switch (e.type) {
    case "play":
      return e.target === me ? t("hit.gave", { name, card: cardName(e.card) }) : null;
    case "steal":
      return e.from === me ? t("hit.stole", { name, card: cardName(e.card) }) : null;
    case "discard":
      return e.from === me ? t("hit.removed", { name, card: cardName(e.card) }) : null;
    case "swap": {
      const [mine, other] = e.a.seat === me ? [e.a, e.b] : [e.b, e.a];
      return mine.seat === me
        ? t("hit.swapped", { name, mine: cardName(mine.card), card: cardName(other.card) })
        : null;
    }
    case "attack":
      return e.target === me ? t("hit.attack", { name }) : null;
    default:
      return null;
  }
}
