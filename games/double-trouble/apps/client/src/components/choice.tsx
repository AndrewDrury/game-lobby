/**
 * Choosing happens on the table itself: the players or cards that are possible light up, say what
 * picking them does, and one tap decides. A swap needs two cards and then the button in the prompt.
 * The server decides what is possible; this only shows it.
 */
import type { CardKey, CardRef, Command, Decision } from "@dt/engine";
import type { ViewMessage } from "@dt/protocol";
import { createContext } from "preact";
import { useContext, useEffect, useState } from "preact/hooks";
import { cardFace, cardName, seatName, signed } from "../game/model";
import {
  type Outcome,
  previewDiscard,
  previewSteal,
  previewSwap,
  previewTarget,
} from "../game/preview";
import { t } from "../i18n";

export interface Option {
  /** What it does; null when that is still open. */
  outcome: Outcome | null;
  /** Shown instead of an outcome. */
  note?: string;
  label: string;
  picked: boolean;
  pick: () => void;
}

export interface Choice {
  decision: Exclude<Decision, { kind: "turn" }>;
  busy: boolean;
  seat: (seat: number) => Option | null;
  card: (seat: number, card: CardKey) => Option | null;
  /** The two cards of a swap, as soon as both are picked. */
  swap: { a: CardRef; b: CardRef; outcomes: [Outcome, Outcome] } | null;
  /** Does the swap, once both cards are picked. */
  confirm: () => void;
  send: (command: Command) => void;
}

const same = (a: CardRef, b: CardRef) => a.seat === b.seat && a.card === b.card;

/** "23 → 19" or "Bust!", also for screen readers. */
export const outcomeText = (o: Outcome): string =>
  o.bust ? t("chooser.busts") : `${signed(o.before)} → ${signed(o.after)}`;

export function useChoice(
  view: ViewMessage,
  busy: boolean,
  send: (command: Command) => void,
): Choice | null {
  const d = view.game?.pending;
  const step = view.game?.step;
  const [picked, setPicked] = useState<CardRef[]>([]);
  useEffect(() => setPicked([]), [step]);
  if (!d || d.kind === "turn" || d.seat !== view.you.seat || view.game?.phase !== "PLAYING")
    return null;
  const nameOf = (seat: number) =>
    seat === view.you.seat ? t("chooser.you") : seatName(view, seat);
  const label = (what: string, o: Outcome | null, note?: string) =>
    [what, o ? outcomeText(o) : note].filter(Boolean).join(": ");
  const [a, b] = picked;
  return {
    decision: d,
    busy,
    send,
    seat: (seat) => {
      if ((d.kind !== "target" && d.kind !== "bonus") || !d.seats.includes(seat)) return null;
      const outcome = d.kind === "target" ? previewTarget(view, d.card, seat) : null;
      // No points to lose yet: the card counts later, so its own value says more than "0 → 0".
      const open = outcome !== null && outcome.before === outcome.after && !outcome.bust;
      const note =
        d.kind === "bonus" ? "−15" : open && d.kind === "target" ? cardFace(d.card) : undefined;
      return {
        outcome: open ? null : outcome,
        note,
        label: label(nameOf(seat), open ? null : outcome, note),
        picked: false,
        pick: () => send({ type: d.kind, seat }),
      };
    },
    card: (seat, card) => {
      if (d.kind === "target" || d.kind === "bonus") return null;
      const ref = { seat, card };
      if (!d.cards.some((c) => same(c, ref))) return null;
      const on = picked.some((c) => same(c, ref));
      const outcome =
        d.kind === "take"
          ? previewSteal(view, d.thief, ref)
          : d.kind === "discard"
            ? previewDiscard(view, ref)
            : a && !b && a.seat !== seat
              ? (previewSwap(view, a, ref).find(
                  // What it does to you, when one of the two cards is yours.
                  (o) => o.seat === (a.seat === view.you.seat ? a.seat : seat),
                ) ?? null)
              : null;
      return {
        outcome,
        label: label(t("chooser.cardOf", { card: cardName(card), name: nameOf(seat) }), outcome),
        picked: on,
        pick: () => {
          if (d.kind !== "swap") return send({ type: "card", seat, card });
          // One card per player: a second one from the same player replaces the first.
          setPicked((cur) =>
            on
              ? cur.filter((c) => !same(c, ref))
              : [...cur.filter((c) => c.seat !== seat), ref].slice(-2),
          );
        },
      };
    },
    swap: a && b ? { a, b, outcomes: previewSwap(view, a, b) } : null,
    confirm: () => {
      if (a && b) send({ type: "swap", a, b });
    },
  };
}

export const ChoiceContext = createContext<Choice | null>(null);
export const useOptions = (): Choice | null => useContext(ChoiceContext);

/** The small label on an option. */
export function Effect({ option }: { option: Pick<Option, "outcome" | "note"> }) {
  const o = option.outcome;
  if (!o) return option.note ? <span class="ch-effect num">{option.note}</span> : null;
  if (o.bust) return <span class="ch-effect is-bust">{t("chooser.busts")}</span>;
  const change = o.after > o.before ? " is-up" : o.after < o.before ? " is-down" : "";
  return (
    <span class={`ch-effect num${change}${o.bonus ? " is-bonus" : ""}`}>
      {signed(o.before)}→<b>{signed(o.after)}</b>
    </span>
  );
}

/** A whole player as an option: an invisible button over the box, and the effect on its corner. */
export function SeatOption({ option, busy }: { option: Option; busy: boolean }) {
  return (
    <>
      <button
        type="button"
        class="op-pick"
        data-choice
        data-testid="op-pick"
        aria-label={option.label}
        disabled={busy}
        onClick={option.pick}
      />
      <Effect option={option} />
    </>
  );
}
