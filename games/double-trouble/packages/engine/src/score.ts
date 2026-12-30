import { BONUS_CARDS, BONUS_POINTS, type CardKey, cardDef, type Rules } from "./config";
import type { PlayerState, ScoreParts } from "./types";

export const isNumber = (c: CardKey): boolean => cardDef(c).kind === "number";
export const isModifier = (c: CardKey): boolean => cardDef(c).kind === "modifier";

/** N1, L1–L3: every rank once, except one pair of 13s that contains the Lucky 13. */
export function isLegalLine(line: readonly CardKey[]): boolean {
  const seen = new Map<number, number>();
  for (const c of line) {
    const rank = cardDef(c).rank;
    if (rank !== undefined) seen.set(rank, (seen.get(rank) ?? 0) + 1);
  }
  for (const [rank, count] of seen) {
    const allowed = rank === 13 && line.includes("lucky13") ? 2 : 1;
    if (count > allowed) return false;
  }
  return true;
}

/** Cards that count towards the seven-card bonus (N5, N6). */
export function bonusCount(line: readonly CardKey[], rules: Rules): number {
  const numbers = line.filter(isNumber);
  if (rules.lucky13PairCountsAs === 2) return numbers.length;
  return new Set(numbers.map((c) => cardDef(c).rank)).size;
}

export const hasBonus = (line: readonly CardKey[], rules: Rules): boolean =>
  bonusCount(line, rules) >= BONUS_CARDS;

const minuses = (cards: readonly CardKey[]): number =>
  cards.reduce((n, c) => n + (cardDef(c).minus ?? 0), 0);

/** Section 10 and, with `rules.brutal`, section 11. */
export function scoreParts(
  p: Pick<PlayerState, "status" | "line" | "after">,
  rules: Rules,
): ScoreParts {
  if (p.status === "busted") {
    let minus = 0;
    if (rules.brutal) {
      minus = minuses(p.after);
      if (rules.brutalModifiersFromBeforeBustCount) minus += minuses(p.line);
    }
    return { numbers: 0, half: false, minus, zero: false, bonus: 0, attack: 0, score: 0 - minus };
  }
  const numbers = p.line.reduce((n, c) => n + (cardDef(c).rank ?? 0), 0);
  const half = p.line.includes("half");
  const minus = minuses(p.line);
  const bonus = hasBonus(p.line, rules) ? BONUS_POINTS : 0;
  const zero = p.line.includes("zero") && bonus === 0;
  let score = (half ? Math.floor(numbers / 2) : numbers) - minus;
  if (!rules.brutal) score = Math.max(0, score);
  if (zero) score = rules.brutal && !rules.brutalZeroIgnoresMinuses ? 0 - minus : 0;
  return { numbers, half, minus, zero, bonus, attack: 0, score: score + bonus };
}

/** What a line is worth right now, for a player in play. */
export function lineScore(line: readonly CardKey[], rules: Rules): number {
  return scoreParts({ status: "active", line: [...line], after: [] }, rules).score;
}
