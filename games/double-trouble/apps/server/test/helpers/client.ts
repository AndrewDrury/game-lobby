/// <reference types="@cloudflare/vitest-plugin/types" />
/** HTTP + WebSocket helpers for server-level end-to-end tests. */
import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import type { CardKey, Command } from "@dt/engine";
import type { AuthRes, ViewMessage } from "@dt/protocol";
import { expect } from "vitest";
import type { GameRoom } from "../../src/game-room";

const BASE = "https://worker.test";
export const PASSWORD = "hunter22";

let ipSeq = 0;
/** A fresh client IP per request so the rate limiter never interferes. */
function nextIp(): string {
  ipSeq++;
  return `10.77.${Math.floor(ipSeq / 250)}.${ipSeq % 250}`;
}

export async function api(
  method: string,
  path: string,
  opts: { body?: unknown; token?: string } = {},
): Promise<Response> {
  const headers: Record<string, string> = { "cf-connecting-ip": nextIp() };
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  return exports.default.fetch(
    new Request(`${BASE}${path}`, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    }),
  );
}

export interface Frame {
  type: string;
  [k: string]: unknown;
}

export interface Conn {
  frames: Frame[];
  send(msg: unknown): void;
  close(): void;
  /** Waits for the first not-yet-consumed frame of this type. */
  next(type: string): Promise<Frame>;
  view(): ViewMessage;
  until<T>(fn: () => T | undefined | false, ms?: number): Promise<T>;
}

async function pollUntil<T>(
  fn: () => T | undefined | false,
  describe: () => string,
  ms: number,
): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timeout; ${describe()}`);
    await new Promise((r) => setTimeout(r, 5));
  }
}

/** Opens a socket for `code`, authenticates with `token`, resolves after the first view. */
export async function connect(code: string, token: string): Promise<Conn> {
  const res = await exports.default.fetch(
    new Request(`${BASE}/ws/game/${code}`, {
      headers: {
        Upgrade: "websocket",
        Origin: "http://localhost:5173",
        "cf-connecting-ip": nextIp(),
      },
    }),
  );
  expect(res.status).toBe(101);
  const ws = res.webSocket as WebSocket;
  ws.accept();
  const frames: Frame[] = [];
  const consumed = new Map<string, number>();
  ws.addEventListener("message", (e) => frames.push(JSON.parse(String(e.data)) as Frame));
  const tail = () => JSON.stringify(frames.slice(-2)).slice(-500);
  const until = <T>(fn: () => T | undefined | false, ms = 4000) =>
    pollUntil(fn, () => `last frames: ${tail()}`, ms);
  const conn: Conn = {
    frames,
    send: (m) => ws.send(JSON.stringify(m)),
    close: () => ws.close(1000, "bye"),
    next: async (type) => {
      const from = consumed.get(type) ?? 0;
      const f = await until(() => frames.filter((x) => x.type === type)[from]);
      consumed.set(type, from + 1);
      return f;
    },
    view: () => {
      const v = [...frames].reverse().find((f) => f.type === "view");
      if (!v) throw new Error("no view yet");
      return v as unknown as ViewMessage;
    },
    until,
  };
  conn.send({ type: "auth", token });
  await until(() => frames.find((f) => f.type === "view"));
  return conn;
}

export interface TestRoom {
  code: string;
  players: AuthRes[];
  clock: { now: number };
  /** Last seat, joined by `startGame` (the join that fills the room auto-starts it). */
  pendingJoin?: string;
}

const roomStub = (code: string) => env.GAME_ROOM.get(env.GAME_ROOM.idFromName(code));

/** Test hooks are read from the Worker env (route) and from the room's own env. */
export function setHooks(on: boolean): void {
  (env as unknown as Record<string, string | undefined>).ALLOW_TEST_HOOKS = on ? "1" : undefined;
}

export async function createRoom(n: number): Promise<TestRoom> {
  const cr = await api("POST", "/api/games", {
    body: {
      roomName: "Full",
      name: "P0",
      password: PASSWORD,
      maxPlayers: Math.max(n, 3),
      listed: false,
    },
  });
  expect(cr.status).toBe(201);
  const host = (await cr.json()) as AuthRes;
  const room: TestRoom = { code: host.code, players: [host], clock: { now: Date.now() } };
  for (let i = 1; i < n - 1; i++) room.players.push(await joinRoom(host.code, `P${i}`));
  if (n > 1) room.pendingJoin = `P${n - 1}`;
  await runInDurableObject(roomStub(host.code), async (r: GameRoom) => {
    const x = r as unknown as { env: Record<string, unknown> };
    x.env = { ...x.env, ALLOW_TEST_HOOKS: "1" };
  });
  return room;
}

export async function joinRoom(code: string, name: string): Promise<AuthRes> {
  const r = await api("POST", `/api/games/${code}/join`, { body: { name, password: PASSWORD } });
  expect(r.status).toBe(201);
  return (await r.json()) as AuthRes;
}

/** Puts cards on top of the deck (of the running game, or of the next one). */
export async function stackCards(code: string, cards: CardKey[]): Promise<void> {
  setHooks(true);
  try {
    const r = await api("POST", `/api/games/${code}/__test/deck`, { body: { cards } });
    expect(r.status).toBe(204);
  } finally {
    setHooks(false);
  }
}

/**
 * Starts the game. Rooms fill to `maxPlayers` and auto-start (T-UX-17), so this joins the
 * held-back last seat; cards stacked before the call are dealt first.
 */
export async function startGame(room: TestRoom): Promise<void> {
  if (room.pendingJoin) {
    room.players.push(await joinRoom(room.code, room.pendingJoin));
    room.pendingJoin = undefined;
  }
}

export async function connectAll(room: TestRoom): Promise<Conn[]> {
  if (room.pendingJoin) await startGame(room);
  const conns: Conn[] = [];
  for (const p of room.players) conns.push(await connect(room.code, p.token));
  // Settle: every client has seen every seat online.
  for (const c of conns) await c.until(() => c.view().seats.every((s) => s.online));
  return conns;
}

const game = (c: Conn) => c.view().game;

/** Waits until the game asks this connection for a choice of this kind (or for any). */
export async function myChoice(c: Conn, kind?: string): Promise<ViewMessage> {
  return c.until(() => {
    const v = c.view();
    const d = v.game?.pending;
    return d && d.seat === v.you.seat && (!kind || d.kind === kind) ? v : undefined;
  });
}

/** Answers the pending choice with the current step number. */
export async function play(c: Conn, command: Command): Promise<void> {
  const v = await myChoice(c);
  const step = v.game?.step as number;
  c.send({ type: "play", step, command });
  await c.until(() => game(c)?.step !== step);
}

/** Changes the totals of the running game, so a test does not need nine rounds to finish. */
export function setTotals(code: string, totals: number[]): Promise<void> {
  return runInDurableObject(roomStub(code), async (_r: GameRoom, s: DurableObjectState) => {
    const state = JSON.parse((await s.storage.get<string>("state")) as string);
    totals.forEach((t, i) => {
      state.players[i].total = t;
    });
    await s.storage.put("state", JSON.stringify(state));
  });
}

/** Three people; the game ends after one short round and seat 0 wins. */
export async function finishedRoom(): Promise<{ room: TestRoom; code: string; conns: Conn[] }> {
  const room = await createRoom(3);
  await stackCards(room.code, ["n12", "n5", "n6"]);
  await startGame(room);
  const conns = await connectAll(room);
  await myChoice(conns[0] as Conn);
  await setTotals(room.code, [190, 0, 0]);
  for (const c of conns) await play(c, { type: "stay" });
  for (const c of conns) await c.until(() => game(c)?.phase === "GAME_OVER");
  return { room, code: room.code, conns };
}
