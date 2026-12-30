/// <reference types="@cloudflare/vitest-plugin/types" />
/** The game over real sockets: moves, automatic steps, absent players, rounds, rematch. */
import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { ABSENT_MS, type AuthRes, IDLE_MS, ViewMessageSchema } from "@dt/protocol";
import { describe, expect, it } from "vitest";
import type { GameRoom } from "../src/game-room";
import {
  api,
  type Conn,
  connect,
  connectAll,
  createRoom,
  finishedRoom,
  myChoice,
  PASSWORD,
  play,
  setTotals,
  stackCards,
  startGame,
} from "./helpers/client";

const stub = (code: string) => env.GAME_ROOM.get(env.GAME_ROOM.idFromName(code));
const setNow = (code: string, ms: number) =>
  runInDurableObject(stub(code), (r: GameRoom) => {
    (r as unknown as { now: () => number }).now = () => ms;
  });
const hooksOn = (code: string) =>
  runInDurableObject(stub(code), (r: GameRoom) => {
    const x = r as unknown as { env: Record<string, unknown> };
    x.env = { ...x.env, ALLOW_TEST_HOOKS: "1" };
  });

async function threeAtTable(cards: Parameters<typeof stackCards>[1]) {
  const room = await createRoom(3);
  await stackCards(room.code, cards);
  await startGame(room);
  const conns = (await connectAll(room)) as [Conn, Conn, Conn];
  return { room, conns };
}

describe("a round", () => {
  it("deals, takes turns, lets the chooser play a card on somebody, and scores", async () => {
    const { conns } = await threeAtTable([
      "n12",
      "n5",
      "n6",
      "flipFour",
      "n1",
      "n2",
      "steal",
      "n3",
    ]);
    const [a, b, c] = conns;
    await myChoice(a, "turn");
    expect(a.view().game?.players.map((p) => p.line)).toEqual([["n12"], ["n5"], ["n6"]]);
    await play(a, { type: "hit" });
    const choice = await myChoice(a, "target");
    expect(choice.game?.pending).toMatchObject({ card: "flipFour", seats: [0, 1, 2] });
    await play(a, { type: "target", seat: 1 });
    // B takes four cards by themselves, then decides about the Steal that came up.
    const steal = await myChoice(b, "target");
    expect(steal.game?.players[1]?.line).toEqual(["n5", "n1", "n2", "n3"]);
    await play(b, { type: "target", seat: 1 });
    await myChoice(b, "take");
    await play(b, { type: "card", seat: 0, card: "n12" });
    await myChoice(b, "turn");
    await play(b, { type: "stay" });
    await play(c, { type: "stay" });
    await myChoice(a, "turn");
    expect(a.view().game?.pending).toMatchObject({ canStay: false }); // no cards left
    for (const x of conns) expect(ViewMessageSchema.safeParse(x.view()).error).toBeUndefined();
    for (const x of conns) x.close();
  });

  it("a double tap, a late tap and another player's tap do nothing", async () => {
    const { conns } = await threeAtTable(["n12", "n5", "n6", "n1", "n2"]);
    const [a, b] = conns;
    const v = await myChoice(a, "turn");
    const step = v.game?.step as number;
    b.send({ type: "play", step, command: { type: "hit" } });
    expect(await b.next("error")).toMatchObject({ code: "E_NOT_YOUR_TURN", command: "play" });
    a.send({ type: "play", step, command: { type: "hit" } });
    a.send({ type: "play", step, command: { type: "hit" } });
    expect(await a.next("error")).toMatchObject({ code: "E_STALE_TURN" });
    expect(a.view().game?.players[0]?.line).toEqual(["n12", "n1"]);
    for (const x of conns) x.close();
  });

  it("the next round starts when everybody present is ready", async () => {
    const { conns } = await threeAtTable(["n12", "n5", "n6"]);
    const [a, b, c] = conns;
    for (const x of conns) await play(x, { type: "stay" });
    const v = await a.until(() => (a.view().roundBreak ? a.view() : undefined));
    expect(v.game?.result?.parts.map((p) => p.score)).toEqual([12, 5, 6]);
    expect(v.roundBreak?.ms).toBeGreaterThan(10_000);
    a.send({ type: "ready" });
    await b.until(() => b.view().roundBreak?.ready.length === 1);
    expect(b.view().game?.phase).toBe("ROUND_END");
    b.send({ type: "ready" });
    c.send({ type: "ready" });
    await a.until(() => a.view().game?.round === 2);
    expect(a.view().game?.players.map((p) => p.total)).toEqual([12, 5, 6]);
    for (const x of conns) x.close();
  });
});

describe("away players", () => {
  it("the server decides for an absent player after a while, and tells the others", async () => {
    const { room, conns } = await threeAtTable(["n12", "n5", "n6"]);
    const [a, b, c] = conns;
    await myChoice(a, "turn");
    a.close();
    const w = await b.until(() => b.view().waiting ?? undefined);
    expect(w.seatId).toBe(room.players[0]?.seatId);
    expect(w.ms).toBeGreaterThan(ABSENT_MS - 5000);
    await setNow(room.code, Date.now() + ABSENT_MS + 2000);
    await runDurableObjectAlarm(stub(room.code));
    const v = await myChoice(b, "turn");
    expect(v.game?.players[0]?.status).toBe("stayed");
    expect(v.waiting).toMatchObject({ seatId: room.players[1]?.seatId, idle: true });
    b.close();
    c.close();
  });

  it("decides for somebody who is there but does nothing, only while other people wait", async () => {
    const { room, conns } = await threeAtTable(["n12", "n5", "n6"]);
    const [a, b, c] = conns;
    await myChoice(a, "turn");
    expect(a.view().waiting).toMatchObject({ seatId: room.players[0]?.seatId, idle: true });
    await setNow(room.code, Date.now() + IDLE_MS + 2000);
    await runDurableObjectAlarm(stub(room.code));
    expect((await myChoice(b, "turn")).game?.players[0]?.status).toBe("stayed");
    a.close();
    c.close();
    await b.until(() => b.view().waiting === null);
    b.close();
  });

  it("holds the game while nobody is there", async () => {
    const { room, conns } = await threeAtTable(["n12", "n5", "n6"]);
    await myChoice(conns[0], "turn");
    for (const x of conns) x.close();
    await new Promise((r) => setTimeout(r, 50));
    await setNow(room.code, Date.now() + 3 * ABSENT_MS);
    await runDurableObjectAlarm(stub(room.code));
    const back = await connect(room.code, (room.players[1] as AuthRes).token);
    expect(back.view().game?.players[0]?.status).toBe("active");
    expect(back.view().waiting?.ms).toBeGreaterThan(0);
    back.close();
  });
});

describe("computer players", () => {
  for (const brutal of [false, true]) {
    it(`one person and three CPUs finish a game (brutal: ${brutal})`, async () => {
      const r = await api("POST", "/api/games", {
        body: {
          roomName: "Solo",
          name: "Ann",
          password: PASSWORD,
          maxPlayers: 4,
          listed: false,
          cpuCount: 3,
          brutal,
        },
      });
      expect(r.status).toBe(201);
      const me = (await r.json()) as AuthRes;
      await hooksOn(me.code);
      const c = await connect(me.code, me.token);
      expect(c.view().seats.map((s) => s.kind)).toEqual(["human", "cpu", "cpu", "cpu"]);
      expect(c.view().room.brutal).toBe(brutal);
      const start = await api("POST", `/api/games/${me.code}/start`, { token: me.token });
      expect(start.status).toBe(204);
      await c.until(() => c.view().game);
      await setTotals(me.code, [100, 120, 110, 130]);
      for (let i = 0; i < 400; i++) {
        const v = await c.until(() => {
          const x = c.view();
          const g = x.game;
          const mine = g?.pending && g.pending.seat === x.you.seat;
          return mine || g?.phase !== "PLAYING" ? x : undefined;
        }, 15_000);
        const g = v.game;
        if (!g || g.phase === "GAME_OVER") break;
        if (g.phase === "ROUND_END") {
          c.send({ type: "ready" });
          await c.until(() => c.view().game?.phase !== "ROUND_END");
          continue;
        }
        const d = g.pending;
        if (d?.kind === "turn") {
          const enough = (g.players[0]?.points ?? 0) >= 20;
          await play(c, { type: enough && d.canStay ? "stay" : "hit" });
        } else if (d?.kind === "target") await play(c, { type: "target", seat: d.seats[0] ?? 0 });
        else if (d?.kind === "bonus") await play(c, { type: "bonus", seat: null });
        else if (d?.kind === "swap") {
          const a = d.cards[0];
          const b = d.cards.find((x) => x.seat !== a?.seat);
          if (a && b) await play(c, { type: "swap", a, b });
        } else if (d?.cards[0]) await play(c, { type: "card", ...d.cards[0] });
      }
      const g = c.view().game;
      expect(g?.phase).toBe("GAME_OVER");
      expect(g?.winners).toHaveLength(1);
      expect(ViewMessageSchema.safeParse(c.view()).error).toBeUndefined();
      // CPUs always want to play again: one tap starts the next game.
      c.send({ type: "rematchRequest" });
      await c.until(() => c.view().game?.phase === "PLAYING");
      expect(c.view().game?.players.map((p) => p.total)).toEqual([0, 0, 0, 0]);
      c.close();
    }, 60_000);
  }
});

describe("leaving and rematch", () => {
  it("a player who leaves on their turn does not stop the game; the last one left wins", async () => {
    const { room, conns } = await threeAtTable(["n12", "n5", "n6"]);
    const [a, b, c] = conns;
    await myChoice(a, "turn");
    const leave = (i: number) =>
      api("POST", `/api/games/${room.code}/leave`, { token: room.players[i]?.token });
    await leave(0);
    await myChoice(b, "turn");
    await leave(1);
    const v = await c.until(() => (c.view().game?.phase === "GAME_OVER" ? c.view() : undefined));
    expect(v.game?.winners).toEqual([2]);
    c.close();
  });

  it("a computer player takes the place of somebody who left before the rematch", async () => {
    const { room, conns } = await finishedRoom();
    const [a, b] = conns as [Conn, Conn, Conn];
    await api("POST", `/api/games/${room.code}/leave`, { token: room.players[2]?.token });
    a.send({ type: "rematchRequest" });
    b.send({ type: "rematchAccept" });
    const v = await a.until(() => (a.view().game?.phase === "PLAYING" ? a.view() : undefined));
    expect(v.seats.map((s) => s.kind)).toEqual(["human", "human", "cpu"]);
    expect(v.game?.players).toHaveLength(3);
    a.close();
    b.close();
  });

  it("everybody agrees to another game: the room stays finished and all are sent there", async () => {
    const { conns } = await finishedRoom();
    const [a, b, c] = conns as [Conn, Conn, Conn];
    const to = { game: "color-dice", code: "ABCDE", invite: "a".repeat(43) };
    a.send({ type: "rematchRequest" });
    await b.until(() => b.frames.some((f) => f.type === "rematchOffer" && f.offer !== null));
    // A different proposal does not count as a yes to the one that is up.
    b.send({ type: "rematchRequest", to });
    b.send({ type: "ping" });
    await b.next("pong");
    const offers = b.frames.filter((f) => f.type === "rematchOffer");
    expect(offers.at(-1)).toMatchObject({ offer: { accepted: [a.view().you.seatId] } });
    b.send({ type: "rematchDecline" });
    b.send({ type: "rematchRequest", to });
    await a.until(() => a.frames.some((f) => JSON.stringify(f).includes(to.invite)));
    a.send({ type: "rematchAccept" });
    c.send({ type: "rematchAccept" });
    for (const x of conns) {
      const end = await x.until(() =>
        x.frames.find((f) => f.type === "rematchOffer" && f.reason === "started"),
      );
      expect(end).toMatchObject({ offer: null, to });
      expect(x.view().room.status).toBe("finished");
      x.close();
    }
  });

  it("name and avatar can change on the results, not during a game", async () => {
    const { conns } = await finishedRoom();
    const [a, b, c] = conns as [Conn, Conn, Conn];
    const profile = { color: "violet", cat: "cat-gif" };
    a.send({ type: "profile", profile, name: "Zed" });
    await b.until(() => b.view().seats[0]?.name === "Zed");
    expect(b.view().seats[0]?.profile).toEqual(profile);
    a.send({ type: "rematchRequest" });
    await b.until(() => b.frames.some((f) => f.type === "rematchOffer" && f.offer !== null));
    b.send({ type: "rematchAccept" });
    c.send({ type: "rematchAccept" });
    await a.until(() => a.view().game?.phase === "PLAYING");
    a.send({ type: "profile", profile, name: "Late" });
    expect((await a.next("error")).code).toBe("E_WRONG_PHASE");
    expect(a.view().seats[0]?.name).toBe("Zed");
    for (const x of conns) x.close();
  });

  it("everybody agrees to a rematch and totals start at 0", async () => {
    const { room, conns } = await finishedRoom();
    const [a, b, c] = conns as [Conn, Conn, Conn];
    expect(a.view().game?.winners).toEqual([0]);
    expect(a.view().seats[0]?.record).toEqual({ wins: 1, ties: 0, losses: 0 });
    a.send({ type: "rematchRequest" });
    await b.until(() => b.frames.some((f) => f.type === "rematchOffer" && f.offer !== null));
    b.send({ type: "rematchAccept" });
    c.send({ type: "rematchAccept" });
    await c.until(() => c.view().game?.phase === "PLAYING");
    expect(c.view().game?.players.map((p) => p.total)).toEqual([0, 0, 0]);
    expect(c.view().game?.round).toBe(1);
    expect(room.players).toHaveLength(3);
    for (const x of conns) x.close();
  });
});

describe("secrets", () => {
  it("no frame ever contains the deck", async () => {
    const { conns } = await threeAtTable(["n12", "n5", "n6"]);
    await myChoice(conns[0], "turn");
    for (const x of conns) {
      const text = JSON.stringify(x.frames);
      expect(text).not.toContain('"deck":');
      expect(text).not.toContain('"tasks":');
      x.close();
    }
  });
});
