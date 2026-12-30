/** What a choice would do, worked out from open cards only, so that every option can say it. */
import {
  type CardKey,
  type CardRef,
  cardDef,
  DEFAULT_RULES,
  hasBonus,
  isLegalLine,
  lineScore,
  type Rules,
} from "@dt/engine";
import type { ViewMessage } from "@dt/protocol";

export interface Outcome {
  seat: number;
  before: number;
  /** Points of the line afterwards; 0 after a bust. */
  after: number;
  bust: boolean;
  /** Seven cards: the round ends. */
  bonus: boolean;
}

const rulesOf = (view: ViewMessage): Rules => ({
  ...DEFAULT_RULES,
  brutal: view.game?.brutal ?? false,
});

const without = (line: readonly CardKey[], card: CardKey): CardKey[] => {
  const i = line.indexOf(card);
  return i < 0 ? [...line] : [...line.slice(0, i), ...line.slice(i + 1)];
};
const plus = (line: readonly CardKey[], card: CardKey): CardKey[] =>
  card === "unlucky7" ? [card] : [...line, card];

function outcome(view: ViewMessage, seat: number, line: CardKey[]): Outcome {
  const rules = rulesOf(view);
  const bust = !isLegalLine(line);
  return {
    seat,
    before: view.game?.players[seat]?.points ?? 0,
    after: bust ? 0 : lineScore(line, rules),
    bust,
    bonus: !bust && hasBonus(line, rules),
  };
}

const lineOf = (view: ViewMessage, seat: number): CardKey[] => view.game?.players[seat]?.line ?? [];

/** A minus card or ½ given to this player; null for cards whose effect is still open. */
export function previewTarget(view: ViewMessage, card: CardKey, seat: number): Outcome | null {
  if (cardDef(card).kind !== "modifier") return null;
  const p = view.game?.players[seat];
  if (!p || p.status === "busted") return null;
  return outcome(view, seat, [...p.line, card]);
}

export const previewSteal = (view: ViewMessage, thief: number, ref: CardRef): Outcome =>
  outcome(view, thief, plus(lineOf(view, thief), ref.card));

export const previewDiscard = (view: ViewMessage, ref: CardRef): Outcome =>
  outcome(view, ref.seat, without(lineOf(view, ref.seat), ref.card));

export const previewSwap = (view: ViewMessage, a: CardRef, b: CardRef): [Outcome, Outcome] => [
  outcome(view, a.seat, plus(without(lineOf(view, a.seat), a.card), b.card)),
  outcome(view, b.seat, plus(without(lineOf(view, b.seat), b.card), a.card)),
];
