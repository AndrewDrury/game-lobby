/**
 * Everything that is a number or a choice in the rules, in one place.
 * Source: docs/double-trouble/rules.json and RULES.md in the lobby repository.
 * `DEFAULT_RULES` answers the open questions (Q1…Q10): change an answer here and nowhere else.
 * A running game keeps the rules it started with, because they are stored in its state.
 */
export interface CardDef {
  kind: "number" | "modifier" | "action";
  /** Number cards: the rank (and the value). */
  rank?: number;
  /** Modifiers: points taken away; the half card has none. */
  minus?: number;
  count: number;
}

export const CARDS = {
  n1: { kind: "number", rank: 1, count: 1 },
  n2: { kind: "number", rank: 2, count: 2 },
  n3: { kind: "number", rank: 3, count: 3 },
  n4: { kind: "number", rank: 4, count: 4 },
  n5: { kind: "number", rank: 5, count: 5 },
  n6: { kind: "number", rank: 6, count: 6 },
  n7: { kind: "number", rank: 7, count: 6 },
  n8: { kind: "number", rank: 8, count: 8 },
  n9: { kind: "number", rank: 9, count: 9 },
  n10: { kind: "number", rank: 10, count: 10 },
  n11: { kind: "number", rank: 11, count: 11 },
  n12: { kind: "number", rank: 12, count: 12 },
  n13: { kind: "number", rank: 13, count: 12 },
  zero: { kind: "number", rank: 0, count: 1 },
  unlucky7: { kind: "number", rank: 7, count: 1 },
  lucky13: { kind: "number", rank: 13, count: 1 },
  minus2: { kind: "modifier", minus: 2, count: 1 },
  minus4: { kind: "modifier", minus: 4, count: 1 },
  minus6: { kind: "modifier", minus: 6, count: 1 },
  minus8: { kind: "modifier", minus: 8, count: 1 },
  minus10: { kind: "modifier", minus: 10, count: 1 },
  half: { kind: "modifier", count: 1 },
  justOneMore: { kind: "action", count: 2 },
  flipFour: { kind: "action", count: 2 },
  swap: { kind: "action", count: 2 },
  steal: { kind: "action", count: 2 },
  discard: { kind: "action", count: 2 },
} as const satisfies Record<string, CardDef>;

export type CardKey = keyof typeof CARDS;
export const CARD_KEYS = Object.keys(CARDS) as [CardKey, ...CardKey[]];

export function isCardKey(value: unknown): value is CardKey {
  return typeof value === "string" && Object.hasOwn(CARDS, value);
}

export function cardDef(card: CardKey): CardDef {
  return CARDS[card];
}

/** The rules work with 2; whether a room may start with 2 is the room's decision (Q1). */
export const ENGINE_MIN_PLAYERS = 2;
export const ENGINE_MAX_PLAYERS = 18;
export const RECOMMENDED_MIN_PLAYERS = 3;

export const BONUS_CARDS = 7;
export const BONUS_POINTS = 15;
export const TARGET_SCORE = 200;
export const FOUR_FLIPS = 4;

export interface Rules {
  /** Official variant: negative rounds, modifiers for busted players, attack instead of bonus. */
  brutal: boolean;
  /** Q3: may a player with no cards stay? */
  stayWithEmptyLine: boolean;
  /** Q2: is an active player who already holds cards still dealt their first card? */
  dealToActivePlayersWithCards: boolean;
  /** Q4: do Lucky 13 and a plain 13 count as two of the seven cards, or as one? */
  lucky13PairCountsAs: 1 | 2;
  /** Q5: does an Unlucky 7 during a Flip Four also remove the cards set aside? */
  unlucky7WipesSetAsideCards: boolean;
  /** Q6: who picks the stolen card. (Swap and Discard are always picked by the drawer.) */
  stealCardChosenBy: "thief" | "drawer";
  /** Q8: a tie at the top means another round for everybody, or a shared win. */
  tieAtTop: "extraRoundAllPlayers" | "sharedWin";
  /** Q9 */
  brutalModifiersFromBeforeBustCount: boolean;
  /** Q10 */
  brutalZeroIgnoresMinuses: boolean;
}

export const DEFAULT_RULES: Rules = {
  brutal: false,
  stayWithEmptyLine: false,
  dealToActivePlayersWithCards: true,
  lucky13PairCountsAs: 2,
  unlucky7WipesSetAsideCards: false,
  stealCardChosenBy: "thief",
  tieAtTop: "extraRoundAllPlayers",
  brutalModifiersFromBeforeBustCount: false,
  brutalZeroIgnoresMinuses: true,
};
