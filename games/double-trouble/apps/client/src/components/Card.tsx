/** The playing cards: light face in every theme; kinds differ by shape and symbol, not colour only. */
import { type CardKey, cardDef, type PublicPlayer } from "@dt/engine";
import { cardFace, cardName } from "../game/model";
import { useT } from "../i18n";
import { Effect, useOptions } from "./choice";

/** Own drawings, 24 × 24 strokes. */
const SYMBOLS: Partial<Record<CardKey, string>> = {
  zero: "M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 1 0 0-17M6 18L18 6",
  unlucky7: "M13 2L5 13h6l-1 9 8-12h-6z",
  lucky13: "M9 6a6 6 0 1 0 0 12a6 6 0 1 0 0-12M15 6a6 6 0 1 1 0 12a6 6 0 1 1 0-12",
  justOneMore: "M12 3v12M7 10l5 5 5-5M5 20h14",
  flipFour: "M4 3h6v8H4zM14 3h6v8h-6zM4 13h6v8H4zM14 13h6v8h-6z",
  swap: "M4 8h15l-4-4M20 16H5l4 4",
  steal: "M20 4v16h-7V4zM10 12H3M6 8.5L2.5 12 6 15.5",
  discard: "M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13",
};

export type CardSize = "mini" | "mid" | "big";

function kindClass(card: CardKey): string {
  const { kind } = cardDef(card);
  if (kind === "action") return "is-action";
  if (kind === "modifier") return "is-minus";
  return SYMBOLS[card] ? "is-special" : "is-number";
}

export interface CardProps {
  card: CardKey;
  size?: CardSize;
  /** One of the cards that caused a bust. */
  culprit?: boolean;
  /** The name is already in the text around it. */
  silent?: boolean;
  class?: string;
}

export function Card({
  card,
  size = "mid",
  culprit = false,
  silent = false,
  class: cls,
}: CardProps) {
  useT();
  const symbol = SYMBOLS[card];
  const face = cardFace(card);
  const named = size === "big" && symbol;
  return (
    <span
      class={`cd cd-${size} ${kindClass(card)}${culprit ? " is-culprit" : ""}${cls ? ` ${cls}` : ""}`}
      style={{ "--rank": cardDef(card).rank ?? 0 }}
      data-card={card}
      {...(silent
        ? { "aria-hidden": "true" as const }
        : { role: "img" as const, "aria-label": cardName(card) })}
    >
      {face ? <b class="cd-face num">{face}</b> : null}
      {symbol ? (
        <svg class="cd-symbol" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d={symbol} />
        </svg>
      ) : null}
      {named ? <span class="cd-name">{cardName(card)}</span> : null}
    </span>
  );
}

const order = (c: CardKey): number => {
  const { rank, minus } = cardDef(c);
  return rank ?? 100 + (minus ?? 0);
};

/** Numbers from low to high, then the minus cards. */
export const sortedLine = (line: readonly CardKey[]): CardKey[] =>
  [...line].sort((a, b) => order(a) - order(b));

/** A player's cards. After a bust they fade, and the pair that did it stays marked. */
export function Line({
  player,
  size,
  class: cls,
}: {
  player: Pick<PublicPlayer, "line" | "after" | "status"> & { seat: number };
  size: CardSize;
  class?: string;
}) {
  const choice = useOptions();
  const cards = sortedLine(player.line);
  const busted = player.status === "busted";
  const double = (c: CardKey) => {
    const { rank } = cardDef(c);
    return rank !== undefined && cards.filter((x) => cardDef(x).rank === rank).length > 1;
  };
  return (
    <span
      class={`cd-line${busted ? " is-busted" : ""}${cards.length + player.after.length > 7 ? " is-long" : ""}${cls ? ` ${cls}` : ""}`}
    >
      {cards.map((c, i) => {
        // Which copy of the same card it is: a card keeps its element when others come and go.
        const key = `${c}-${cards.indexOf(c) - i}`;
        const card = <Card key={key} card={c} size={size} culprit={busted && double(c)} />;
        const option = choice?.card(player.seat, c);
        if (!option) return card;
        return (
          <button
            key={`pick-${key}`}
            type="button"
            class={`cd-pick${option.picked ? " is-on" : ""}`}
            data-choice
            aria-pressed={option.picked ? "true" : "false"}
            aria-label={option.label}
            disabled={choice?.busy}
            onClick={option.pick}
          >
            <Card card={c} size={size} silent />
            <Effect option={option} />
          </button>
        );
      })}
      {player.after.map((c, i) => (
        <Card key={`after-${c}-${i}`} card={c} size={size} class="is-after" />
      ))}
    </span>
  );
}
