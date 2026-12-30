/**
 * Test-only hooks: a stacked deck and an injectable clock. Everything here is inert unless
 * `env.ALLOW_TEST_HOOKS === "1"`, which is set only in the git-ignored `.dev.vars` / test config,
 * never in wrangler.jsonc.
 */
import { type CardKey, fromJSON, isCardKey, stackDeck, toJSON } from "@dt/engine";

export const STACK_KEY = "testStack";
export const CLOCK_KEY = "testClockMs";
/** Caps for hook payloads so a test hook can't bloat storage. */
export const MAX_TEST_CARDS = 200;
export const MAX_ADVANCE_MS = 30 * 24 * 60 * 60_000;

export function hooksEnabled(env: { ALLOW_TEST_HOOKS?: string }): boolean {
  return env.ALLOW_TEST_HOOKS === "1";
}

/** The cards to put on top of the next game's deck (taken once), or none. */
export async function takeStack(
  env: { ALLOW_TEST_HOOKS?: string },
  storage: DurableObjectStorage,
): Promise<CardKey[]> {
  if (!hooksEnabled(env)) return [];
  const stack = (await storage.get<string[]>(STACK_KEY)) ?? [];
  await storage.delete(STACK_KEY);
  return stack.filter(isCardKey);
}

/** Body of `POST /api/games/:code/__test/deck` and `/__test/clock`. */
export type TestHookInput =
  | { kind: "deck"; cards: CardKey[] }
  | { kind: "clock"; advanceMs: number };

/** Hand-written validation (the server has no direct zod dependency). */
export function parseTestHook(kind: string, body: unknown): TestHookInput | null {
  if (body === null || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (Object.keys(b).length !== 1) return null;
  if (kind === "deck" && Array.isArray(b.cards)) {
    if (b.cards.length > MAX_TEST_CARDS || !b.cards.every(isCardKey)) return null;
    return { kind, cards: b.cards as CardKey[] };
  }
  if (kind === "clock") {
    const ms = b.advanceMs;
    if (typeof ms !== "number" || !Number.isInteger(ms) || ms < 0 || ms > MAX_ADVANCE_MS)
      return null;
    return { kind, advanceMs: ms };
  }
  return null;
}

/** Matches `POST /api/games/:code/__test/(deck|clock)`; returns the raw code and kind. */
export function matchTestHook(
  method: string,
  pathname: string,
): { code: string; kind: "deck" | "clock" } | null {
  const m = /^\/api\/games\/([^/]+)\/__test\/(deck|clock)$/.exec(pathname);
  if (method !== "POST" || !m) return null;
  return { code: m[1] as string, kind: m[2] as "deck" | "clock" };
}

/** Runs a hook: cards go on top of the running game's deck, or wait for the next game. */
export async function applyTestHook(
  storage: DurableObjectStorage,
  input: TestHookInput,
  clockOffsetMs: number,
): Promise<number> {
  if (input.kind === "clock") {
    const next = clockOffsetMs + input.advanceMs;
    await storage.put(CLOCK_KEY, next);
    return next;
  }
  const raw = await storage.get<string>("state");
  const state = raw === undefined ? null : fromJSON(raw);
  if (state && state.phase !== "GAME_OVER") {
    await storage.put("state", toJSON(stackDeck(state, input.cards)));
  } else await storage.put(STACK_KEY, input.cards);
  return clockOffsetMs;
}
