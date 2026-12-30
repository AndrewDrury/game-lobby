/**
 * Stats across all games. Every game saves its finished games in this browser under its own key
 * (`historyKey` in games.json, format in the README). The lobby only reads them. Storage content
 * is untrusted: anything malformed is skipped.
 */
export type Result = "W" | "T" | "L";

export interface PlayedGame {
  gameId: string;
  code: string;
  game: number;
  result: Result;
  at: number;
  myScore?: number;
  opponents: { name: string; score: number }[];
}

export interface Totals {
  played: number;
  wins: number;
  ties: number;
  losses: number;
  winPercent: number;
  bestScore: number | null;
}

const isScore = (v: unknown): v is number => Number.isSafeInteger(v);
const MAX_DATE = 8.64e15; // the latest time a Date can hold

export function parseHistory(gameId: string, raw: string | null): PlayedGame[] {
  if (raw === null) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const seen = new Set<string>();
  const out: PlayedGame[] = [];
  for (const r of data as Record<string, unknown>[]) {
    if (typeof r !== "object" || r === null) continue;
    const { code, game, at, myScore } = r;
    // Early Color Dice entries stored `won: boolean` instead of a result.
    const result = r.result ?? (typeof r.won === "boolean" ? (r.won ? "W" : "L") : undefined);
    if (result !== "W" && result !== "T" && result !== "L") continue;
    if (typeof code !== "string" || typeof game !== "number") continue;
    if (typeof at !== "number" || !(at >= 0 && at <= MAX_DATE)) continue;
    if (seen.has(`${code}:${game}`)) continue;
    seen.add(`${code}:${game}`);
    const opponents = (Array.isArray(r.opponents) ? r.opponents : [])
      .filter((o) => typeof o?.name === "string" && isScore(o.score))
      .map((o) => ({ name: o.name as string, score: o.score as number }));
    out.push({
      gameId,
      code,
      game,
      result,
      at,
      opponents,
      ...(isScore(myScore) ? { myScore } : {}),
    });
  }
  return out;
}

/** Finished games of every listed game, newest first. */
export function readAll(
  games: readonly { id: string; historyKey: string }[],
  read: (key: string) => string | null,
): PlayedGame[] {
  return games
    .flatMap((g) => {
      try {
        return parseHistory(g.id, read(g.historyKey));
      } catch {
        return []; // storage blocked by the browser
      }
    })
    .sort((a, b) => b.at - a.at);
}

export function totals(played: readonly PlayedGame[]): Totals {
  const count = (r: Result) => played.filter((g) => g.result === r).length;
  const scores = played.flatMap((g) => (g.myScore === undefined ? [] : [g.myScore]));
  const wins = count("W");
  return {
    played: played.length,
    wins,
    ties: count("T"),
    losses: count("L"),
    winPercent: played.length === 0 ? 0 : Math.round((wins / played.length) * 100),
    bestScore: scores.length === 0 ? null : scores.reduce((a, b) => Math.max(a, b)),
  };
}
