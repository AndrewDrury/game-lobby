import {
  advance,
  applyCommand,
  type CardKey,
  type Command,
  canAdvance,
  cardsInFlight,
  createGame,
  type GameState,
  type Rules,
  type Status,
} from "../src/index";

/** Test shorthand: 5, "U7", "L13", 0, "-4", "/2" and action names → card keys. */
export type Short = number | string;
const NAMES: Record<string, CardKey> = {
  U7: "unlucky7",
  L13: "lucky13",
  "/2": "half",
  One: "justOneMore",
  Four: "flipFour",
  Swap: "swap",
  Steal: "steal",
  Discard: "discard",
};
export function k(c: Short): CardKey {
  if (typeof c === "number") return c === 0 ? "zero" : (`n${c}` as CardKey);
  return NAMES[c] ?? (`minus${c.slice(1)}` as CardKey);
}
export const ks = (...c: Short[]): CardKey[] => c.map(k);

export const A = 0;
export const B = 1;
export const C = 2;
export const D = 3;

/** Deterministic random numbers. */
export function seeded(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}
export const rng = seeded(7);

/** Shows every card until somebody has to choose or the round is over. */
export function settle(s: GameState): GameState {
  let x = s;
  for (let i = 0; canAdvance(x); i++) {
    if (i > 500) throw new Error("the game does not come to a choice");
    x = advance(x, rng);
  }
  return x;
}

/** A command by the seat that must choose, run on to the next choice. */
export function go(s: GameState, seat: number, command: Command): GameState {
  const r = applyCommand(s, seat, command, rng);
  if (!r.ok) throw new Error(`${r.error.code} ${r.error.reason ?? ""}`);
  return settle(r.state);
}
export const refused = (s: GameState, seat: number, command: Command): boolean =>
  !applyCommand(s, seat, command, rng).ok;
export const hit = (s: GameState, seat: number) => go(s, seat, { type: "hit" });
export const stay = (s: GameState, seat: number) => go(s, seat, { type: "stay" });
export const on = (s: GameState, seat: number, target: number) =>
  go(s, seat, { type: "target", seat: target });
export const pick = (s: GameState, seat: number, from: number, card: Short) =>
  go(s, seat, { type: "card", seat: from, card: k(card) });
export const swap = (s: GameState, seat: number, a: [number, Short], b: [number, Short]) =>
  go(s, seat, {
    type: "swap",
    a: { seat: a[0], card: k(a[1]) },
    b: { seat: b[0], card: k(b[1]) },
  });

export const line = (s: GameState, seat: number): string[] =>
  [...(s.players[seat]?.line ?? [])].sort();
export const cards = (...c: Short[]): string[] => ks(...c).sort();
export const status = (s: GameState, seat: number): Status | undefined => s.players[seat]?.status;
export const score = (s: GameState, seat: number): number | undefined =>
  s.result?.parts[seat]?.score;
export const total = (s: GameState, seat: number): number | undefined => s.players[seat]?.total;

/** A new round: C (the last seat) deals, so A gets the first card. */
export function deal(deck: Short[], players = 3, rules: Partial<Rules> = {}): GameState {
  return settle(createGame(players, { rng, stack: ks(...deck), dealer: players - 1, rules }));
}

export interface Setup {
  lines: Short[][];
  busted?: number[];
  stayed?: number[];
  /** Next cards, first one first; the rest of the deck stays below them. */
  deck?: Short[];
  /** Nothing below `deck`; all other cards are in the discard pile (or nowhere with "none"). */
  only?: boolean | "none";
  turn?: number;
  totals?: number[];
  rules?: Partial<Rules>;
}

/** A table in the middle of a round with a choice pending. */
export function table(o: Setup): GameState {
  const n = o.lines.length;
  const s = createGame(n, { rng, dealer: n - 1, rules: o.rules });
  const take = (c: Short): CardKey => {
    const i = s.deck.indexOf(k(c));
    if (i < 0) throw new Error(`no more ${c}`);
    return s.deck.splice(i, 1)[0] as CardKey;
  };
  s.players.forEach((p, i) => {
    p.line = (o.lines[i] ?? []).map(take);
    p.total = o.totals?.[i] ?? 0;
    if (o.busted?.includes(i)) p.status = "busted";
    if (o.stayed?.includes(i)) p.status = "stayed";
  });
  const next = (o.deck ?? []).map(take).reverse();
  if (o.only) {
    s.discard = o.only === "none" ? [] : s.deck;
    s.deck = [];
  }
  s.deck.push(...next);
  s.tasks = [{ t: "turn", next: o.turn ?? A }];
  return settle(s);
}

export function allCards(s: GameState): CardKey[] {
  return [
    ...s.deck,
    ...s.discard,
    ...s.players.flatMap((p) => [...p.line, ...p.after]),
    ...cardsInFlight(s),
  ].sort();
}
