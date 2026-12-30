/**
 * Computer players. They use only what everybody at the table can know: the lines, the totals and
 * which cards have not been seen yet. The order of the deck is never looked at: `unseen` is a count.
 */
import { BONUS_CARDS, BONUS_POINTS, type CardKey, cardDef, TARGET_SCORE } from "./config";
import { bonusCount, hasBonus, isLegalLine, isNumber, lineScore } from "./score";
import type { CardRef, Command, Decision, GameState, PlayerState } from "./types";

type Lines = CardKey[][];

function unseen(s: GameState): Map<CardKey, number> {
  const pile = s.deck.length > 0 ? s.deck : s.discard;
  const out = new Map<CardKey, number>();
  for (const c of pile) out.set(c, (out.get(c) ?? 0) + 1);
  return out;
}

/** Share of the unseen cards that would bust this line. */
export function bustChance(s: GameState, line: readonly CardKey[]): number {
  let bad = 0;
  let all = 0;
  for (const [c, n] of unseen(s)) {
    all += n;
    if (isNumber(c) && c !== "unlucky7" && !isLegalLine([...line, c])) bad += n;
  }
  return all === 0 ? 0 : bad / all;
}

const after = (line: readonly CardKey[], c: CardKey): CardKey[] =>
  c === "unlucky7" ? [c] : [...line, c];

/** What a line is worth to its owner, with a little credit for being close to the bonus. */
function worth(s: GameState, p: PlayerState, line: readonly CardKey[]): number {
  if (p.status === "busted") return 0;
  if (!isLegalLine(line)) return 0;
  const zero = line.includes("zero") && !hasBonus(line, s.rules);
  const near = p.status === "active" ? Math.max(0, bonusCount(line, s.rules) - 4) * 2 : 0;
  if (!zero) return lineScore(line, s.rules) + near;
  const rest = lineScore(
    line.filter((c) => c !== "zero"),
    s.rules,
  );
  return p.status === "active" ? rest * 0.3 : 0;
}

/** Expected worth after one more card from the deck. */
function worthAfterDraw(s: GameState, p: PlayerState): number {
  let sum = 0;
  let all = 0;
  for (const [c, n] of unseen(s)) {
    all += n;
    // Other cards are mostly played on somebody else.
    sum += n * worth(s, p, isNumber(c) ? after(p.line, c) : p.line);
  }
  return all === 0 ? worth(s, p, p.line) : sum / all;
}

/** Expected worth after four forced cards. */
function worthAfterFour(s: GameState, p: PlayerState): number {
  const safe = 1 - bustChance(s, p.line);
  let gain = 0;
  let all = 0;
  for (const [c, n] of unseen(s)) {
    all += n;
    gain += n * (cardDef(c).rank ?? 0);
  }
  const mean = all === 0 ? 0 : gain / all;
  const numbers = bonusCount(p.line, s.rules);
  const bonus = numbers + 3 >= BONUS_CARDS ? BONUS_POINTS : 0;
  // Each new number adds a rank that can bust, so the later cards are riskier.
  const survive = safe * safe * 0.95 * safe * 0.9 * safe * 0.85;
  return survive * (worth(s, p, p.line) + 3 * mean + bonus);
}

/** Points of a leader matter more. */
const threat = (p: PlayerState): number => 0.4 + Math.max(0, p.total) / TARGET_SCORE;

/** How good a table looks for `me`: own line against everybody else's. */
function tableValue(s: GameState, me: number, lines: Lines): number {
  return s.players.reduce((sum, p, i) => {
    const w = worth(s, p, lines[i] ?? []);
    return sum + (i === me ? w * 1.2 : -w * threat(p));
  }, 0);
}

const linesOf = (s: GameState): Lines => s.players.map((p) => [...p.line]);

function without(line: readonly CardKey[], card: CardKey): CardKey[] {
  const i = line.indexOf(card);
  return line.filter((_, k) => k !== i);
}

function best<T>(options: readonly T[], value: (o: T) => number, rand: () => number): T {
  let top = options[0] as T;
  let score = Number.NEGATIVE_INFINITY;
  for (const o of options) {
    const v = value(o) + rand() * 0.01; // breaks ties
    if (v > score) {
      score = v;
      top = o;
    }
  }
  return top;
}

function afterTake(s: GameState, thief: number, ref: CardRef): Lines {
  const lines = linesOf(s);
  lines[ref.seat] = without(lines[ref.seat] ?? [], ref.card);
  lines[thief] = after(lines[thief] ?? [], ref.card);
  return lines;
}

/** Would staying now lose the game to somebody who has already finished the round? */
function mustRisk(s: GameState, seat: number): boolean {
  const me = s.players[seat] as PlayerState;
  const mine = me.total + lineScore(me.line, s.rules);
  const others = s.players
    .filter((p, i) => i !== seat && !p.left && p.status !== "busted")
    .map((p) => p.total + lineScore(p.line, s.rules));
  const top = Math.max(0, ...others);
  return top >= TARGET_SCORE && mine <= top;
}

function targetValue(
  s: GameState,
  d: Extract<Decision, { kind: "target" }>,
  target: number,
): number {
  const p = s.players[target] as PlayerState;
  const now = worth(s, p, p.line);
  const sign = target === d.seat ? 1.2 : -threat(p);
  if (cardDef(d.card).kind === "modifier") {
    if (p.status === "busted") return sign * -(cardDef(d.card).minus ?? 0);
    return sign * (worth(s, p, [...p.line, d.card]) - now);
  }
  if (d.card === "justOneMore") return sign * (worthAfterDraw(s, p) - now - 2);
  if (d.card === "flipFour") return sign * (worthAfterFour(s, p) - now);
  // Steal: the thief will take what suits them best.
  const base = tableValue(s, d.seat, linesOf(s));
  const cards = s.players.flatMap((o, seat) =>
    seat === target || o.status === "busted" ? [] : o.line.map((card) => ({ seat, card })),
  );
  if (cards.length === 0) return 0;
  const ref = best(
    cards,
    (c) => tableValue(s, target, afterTake(s, target, c)),
    () => 0,
  );
  return tableValue(s, d.seat, afterTake(s, target, ref)) - base;
}

/** A legal command for the pending choice of `seat`. `rand` returns a number in [0, 1). */
export function cpuCommand(s: GameState, seat: number, rand: () => number): Command {
  const d = s.pending;
  if (!d || d.seat !== seat) return { type: "hit" };
  switch (d.kind) {
    case "turn": {
      if (!d.canStay) return { type: "hit" };
      if (mustRisk(s, seat)) return { type: "hit" };
      const p = s.players[seat] as PlayerState;
      const nerve = (rand() - 0.5) * 3; // not every computer player stops at the same point
      return { type: worthAfterDraw(s, p) + nerve > worth(s, p, p.line) ? "hit" : "stay" };
    }
    case "target":
      return { type: "target", seat: best(d.seats, (t) => targetValue(s, d, t), rand) };
    case "take": {
      const ref = best(d.cards, (c) => tableValue(s, seat, afterTake(s, d.thief, c)), rand);
      return { type: "card", ...ref };
    }
    case "discard": {
      const value = (c: CardRef) => {
        const lines = linesOf(s);
        lines[c.seat] = without(lines[c.seat] ?? [], c.card);
        return tableValue(s, seat, lines);
      };
      return { type: "card", ...best(d.cards, value, rand) };
    }
    case "swap": {
      const pairs = d.cards.flatMap((a, i) =>
        d.cards.slice(i + 1).flatMap((b) => (b.seat === a.seat ? [] : [{ a, b }])),
      );
      const value = ({ a, b }: { a: CardRef; b: CardRef }) => {
        const lines = linesOf(s);
        lines[a.seat] = after(without(lines[a.seat] ?? [], a.card), b.card);
        lines[b.seat] = after(without(lines[b.seat] ?? [], b.card), a.card);
        return tableValue(s, seat, lines);
      };
      return { type: "swap", ...best(pairs, value, rand) };
    }
    case "bonus": {
      // Take the points unless a leader would win with this round.
      const mine = (s.players[seat]?.total ?? 0) + (s.result?.parts[seat]?.score ?? 0);
      const rival = d.seats.find(
        (i) => (s.players[i]?.total ?? 0) + (s.result?.parts[i]?.score ?? 0) >= mine,
      );
      const end = s.players.some(
        (p, i) => p.total + (s.result?.parts[i]?.score ?? 0) >= TARGET_SCORE,
      );
      return { type: "bonus", seat: end && rival !== undefined ? rival : null };
    }
  }
}
