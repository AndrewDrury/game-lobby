import type { ClientMessage, RematchOffer } from "@dt/protocol";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProfilePanel } from "../src/components/ProfilePanel";
import { SeatList } from "../src/components/SeatList";
import { Settings } from "../src/components/SettingsPanel";
import { recordResult } from "../src/game/recordResult";
import { celebrationKey, claimCelebration } from "../src/game/useReveal";
import {
  _resetHistoryForTests,
  exportTransferCode,
  getHistory,
  HISTORY_CAP,
  HISTORY_KEY,
  historyStats,
  historyTotals,
  importTransferCode,
  recordGame,
  sanitizeHistory,
} from "../src/history";
import { GameOver, type GameOverProps } from "../src/screens/GameOver";
import { _setOtherGamesForTests, followSwitch, takeAutoJoin } from "../src/switchGame";
import { CODE, makeGameView } from "./fixtures/views";

beforeEach(() => {
  localStorage.clear();
  _resetHistoryForTests();
});
afterEach(cleanup);

const rec = (wins: number, ties: number, losses: number) => ({
  wins,
  ties,
  losses,
});

describe("SeatList record", () => {
  const seats = () => makeGameView({ players: 2 }).seats;

  it("is hidden while every seat is 0-0", () => {
    const { container } = render(<SeatList seats={seats()} youSeatId={null} isHost={false} />);
    expect(container.querySelector("[data-record]")).toBeNull();
  });

  it("shows W-L for every seat once anyone has played", () => {
    const s = seats();
    s[0] = { ...(s[0] as (typeof s)[number]), record: rec(3, 1, 0) };
    const { container } = render(<SeatList seats={s} youSeatId={null} isHost={false} />);
    const shown = [...container.querySelectorAll("[data-record]")].map((e) => e.textContent);
    expect(shown).toEqual(["3–1–0", "0–0–0"]);
  });
});

describe("GameOver record column and device history", () => {
  function over(seatRecords: Array<{ wins: number; ties: number; losses: number }>) {
    const v = makeGameView({ players: 2, winners: [1], totals: [120, 204] });
    v.seats = v.seats.map((s, i) => ({
      ...s,
      record: seatRecords[i] as { wins: number; ties: number; losses: number },
    }));
    return v;
  }
  const mount = (v: ReturnType<typeof over>) => {
    recordResult(v);
    return render(
      <GameOver
        view={v}
        rematchBusy={false}
        send={() => true}
        onRematch={() => {}}
        onHome={() => {}}
      />,
    );
  };

  it("renders the Record column and logs the game once", () => {
    const v = over([rec(0, 0, 2), rec(2, 0, 0)]);
    const { container, unmount } = mount(v);
    expect(screen.getByRole("columnheader", { name: "Record" })).toBeTruthy();
    const cells = [...container.querySelectorAll("td[data-record]")].map((c) => c.textContent);
    expect(cells.sort()).toEqual(["0–0–2", "2–0–0"]);
    expect(getHistory()).toHaveLength(1);
    expect(getHistory()[0]).toMatchObject({ code: CODE, game: 2, result: "L" });
    expect(getHistory()[0]?.players).toBe(2);
    expect(getHistory()[0]?.myScore).toBe(120);
    expect(getHistory()[0]?.opponents).toMatchObject([{ name: "Cleo", score: 204 }]);
    unmount();
    mount(v); // reload at game over: same game number, no duplicate
    expect(getHistory()).toHaveLength(1);
    expect(historyTotals()).toEqual({ wins: 0, ties: 0, losses: 1 });
  });
});

describe("moving to another game", () => {
  const twin = {
    id: "twin",
    name: "Twin Dice",
    url: "/twin/",
    server: "http://twin.test",
    sessions: "twin:sessions",
    min: 2,
    max: 5,
  };
  afterEach(() => {
    _setOtherGamesForTests([]);
    vi.unstubAllGlobals();
  });
  const view = () => makeGameView({ players: 3, winners: [1], totals: [120, 204, 50] });
  const mount = (v: ReturnType<typeof view>, props: Partial<GameOverProps> = {}) => {
    const send = vi.fn((_: ClientMessage) => true);
    const onRematch = vi.fn();
    claimCelebration(celebrationKey(v)); // the reveal has been seen
    render(
      <GameOver
        view={v}
        rematchBusy={false}
        send={send}
        onRematch={onRematch}
        onHome={() => {}}
        {...props}
      />,
    );
    return { send, onRematch };
  };
  const offerOf = (v: ReturnType<typeof view>): RematchOffer => ({
    fromSeatId: v.seats[1]?.seatId ?? "",
    fromName: "Cleo",
    fromProfile: { color: "teal", cat: "mad-cat" },
    accepted: [v.seats[1]?.seatId ?? ""],
    expiresAt: Date.now() + 60_000,
    to: { game: "twin", code: "ABCDE", invite: "a".repeat(43) },
  });

  it("opens a room there first and only then replaces the request on the table", async () => {
    _setOtherGamesForTests([twin]);
    const v = view();
    const { to: _, ...rematch } = offerOf(v);
    let answer: (r: unknown) => void = () => {};
    const fetchFn = vi.fn((_url: string, _init: RequestInit) => new Promise((r) => (answer = r)));
    vi.stubGlobal("fetch", fetchFn);
    const { send } = mount(v, { rematch });
    fireEvent.click(screen.getByRole("button", { name: "Play Twin Dice instead" }));
    await waitFor(() => expect(fetchFn).toHaveBeenCalledOnce());
    expect(send).not.toHaveBeenCalled();
    const body = JSON.parse(String(fetchFn.mock.calls[0]?.[1].body));
    expect(body).toMatchObject({ maxPlayers: 3, listed: false });
    const room = { code: "FGHJK", token: "t".repeat(43), seatId: "seat0009" };
    answer({ ok: true, json: async () => ({ ...room, inviteKey: "b".repeat(43) }) });
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    expect(send.mock.calls.map(([m]) => m)).toEqual([
      { type: "rematchDecline" },
      { type: "rematchRequest", to: { game: "twin", code: "FGHJK", invite: "b".repeat(43) } },
    ]);
    expect(JSON.parse(localStorage.getItem("twin:sessions") ?? "{}").FGHJK.token).toBe(room.token);
  });

  it("a game with too few seats is named but cannot be picked", () => {
    _setOtherGamesForTests([{ ...twin, max: 2 }]);
    const v = view();
    v.seats = v.seats.map((s) => ({ ...s, kind: "human" as const }));
    mount(v);
    const button = screen.getByRole("button", { name: "Twin Dice is for up to 2 players" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it("Rematch after looking at the results asks again instead of agreeing to another game", () => {
    _setOtherGamesForTests([twin]);
    const v = view();
    const { send, onRematch } = mount(v, { rematch: offerOf(v) });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Rematch" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Rematch" }));
    expect(onRematch).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Rematch" }).textContent).toContain(
      "wants to play Twin Dice next",
    );
    fireEvent.click(screen.getByRole("button", { name: "Let's play" }));
    expect(send).toHaveBeenCalledWith({ type: "rematchAccept" });
  });

  it("follows only known games and joins that room by itself once", () => {
    _setOtherGamesForTests([twin]);
    const go = vi.fn();
    followSwitch({ game: "unknown", code: "ABCDE", invite: "x" }, go);
    expect(go).not.toHaveBeenCalled();
    followSwitch({ game: "twin", code: "ABCDE", invite: "x" }, go);
    expect(go).toHaveBeenCalledWith("/twin/#/join/ABCDE/x");
    expect(takeAutoJoin("ZZZZZ")).toBe(false);
    expect(takeAutoJoin("ABCDE")).toBe(true);
    expect(takeAutoJoin("ABCDE")).toBe(false);
  });
});

describe("device history storage", () => {
  it("sanitizes detailed history and computes record stats", () => {
    const clean = sanitizeHistory([
      {
        code: CODE,
        game: 1,
        result: "W",
        at: 10,
        opponents: [{ name: "<b>Alex</b>", colour: "coral", cat: "mad-cat", score: 64 }],
        myScore: 87,
        players: 2,
      },
      { code: CODE, game: 2, result: "T", at: 20, myScore: 70 },
      { code: CODE, game: 3, result: "W", at: 30, myScore: 92 },
    ]);
    expect(clean[0]?.opponents?.[0]?.name).toBe("<b>Alex</b>");
    expect(historyStats(clean)).toEqual({
      wins: 2,
      ties: 1,
      losses: 0,
      gamesPlayed: 3,
      winPercent: 67,
      streak: 1,
      streakResult: "W",
      bestScore: 92,
    });
  });

  it("dedupes by code + game and caps the list (newest kept)", () => {
    recordGame({ code: CODE, game: 1, result: "W", at: 1 });
    recordGame({ code: CODE, game: 1, result: "L", at: 2 });
    expect(getHistory()).toHaveLength(1);
    for (let i = 2; i < HISTORY_CAP + 50; i++)
      recordGame({ code: CODE, game: i, result: "W", at: i });
    const h = getHistory();
    expect(h).toHaveLength(HISTORY_CAP);
    expect(h.at(-1)?.game).toBe(HISTORY_CAP + 49);
    expect(JSON.parse(localStorage.getItem(HISTORY_KEY) as string)).toHaveLength(HISTORY_CAP);
  });

  it("ignores corrupt storage and drops malformed entries", () => {
    localStorage.setItem(HISTORY_KEY, "{not json");
    expect(getHistory()).toEqual([]);
    _resetHistoryForTests();
    localStorage.setItem(
      HISTORY_KEY,
      JSON.stringify([
        { code: CODE, game: 1, result: "W", at: 5 },
        { code: CODE, game: 1, result: "L", at: 6 },
        { code: "bad!", game: 1, result: "W", at: 1 },
        { code: CODE, game: -3, result: "W", at: 1 },
        { code: CODE, game: 2, result: "yes", at: 1 },
        { code: CODE, game: 3, result: "W", at: Number.NaN },
        "junk",
        null,
        { code: CODE, game: 4, result: "L", at: 9, extra: "<script>" },
      ]),
    );
    expect(getHistory()).toEqual([
      { code: CODE, game: 1, result: "W", at: 5 },
      { code: CODE, game: 4, result: "L", at: 9 },
    ]);
    expect(sanitizeHistory({ not: "array" })).toEqual([]);
    expect(
      sanitizeHistory(
        Array.from({ length: HISTORY_CAP + 5 }, (_, i) => ({
          code: CODE,
          game: i + 1,
          result: "W",
          at: i,
        })),
      ),
    ).toHaveLength(HISTORY_CAP);
  });

  it("Settings shows the record", () => {
    recordGame({ code: CODE, game: 1, result: "W", at: 1 });
    recordGame({ code: CODE, game: 2, result: "L", at: 2 });
    render(<Settings onClose={vi.fn()} onPanel={vi.fn()} />);
    expect(screen.getByText(/Your record: 1 W – 0 T – 1 L/)).toBeTruthy();
  });

  it("profile panel renders record, theme, history, and opens settings", () => {
    recordGame({
      code: CODE,
      game: 1,
      result: "W",
      at: Date.now(),
      opponents: [{ name: "Alex", colour: "coral", cat: "mad-cat", score: 64 }],
      myScore: 87,
      players: 2,
    });
    const onPanel = vi.fn();
    render(
      <ProfilePanel
        profile={{ color: "sky", cat: "mad-cat" }}
        name="Me"
        onClose={vi.fn()}
        onPanel={onPanel}
      />,
    );
    expect(screen.getByRole("dialog", { name: "Profile" })).toBeTruthy();
    expect(screen.getByText("1–0–0")).toBeTruthy();
    expect(screen.getByText(/Alex 64/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));
    expect(onPanel).toHaveBeenCalledWith("settings");
  });
});

describe("transfer code", () => {
  const seed = (n: number, from = 1) => {
    for (let i = from; i < from + n; i++)
      recordGame({
        code: CODE,
        game: i,
        result: i % 2 === 0 ? "W" : "L",
        at: i,
      });
  };

  it("round-trips into an empty store", () => {
    seed(5);
    const code = exportTransferCode();
    expect(code).toMatch(/^DT1\.[A-Za-z0-9_-]+$/);
    const before = historyTotals();
    localStorage.clear();
    _resetHistoryForTests();
    expect(importTransferCode(code)).toEqual({ ok: true, added: 5 });
    expect(historyTotals()).toEqual(before);
  });

  it("round-trips ties", () => {
    recordGame({ code: CODE, game: 1, result: "W", at: 1 });
    recordGame({ code: CODE, game: 2, result: "T", at: 2 });
    recordGame({ code: CODE, game: 3, result: "L", at: 3 });
    const code = exportTransferCode();
    localStorage.clear();
    _resetHistoryForTests();
    expect(importTransferCode(code)).toEqual({ ok: true, added: 3 });
    expect(historyTotals()).toEqual({ wins: 1, ties: 1, losses: 1 });
  });

  it("round-trips detailed history", () => {
    recordGame({
      code: CODE,
      game: 1,
      result: "W",
      at: 10,
      opponents: [{ name: "Alex", colour: "coral", cat: "mad-cat", score: 64 }],
      myScore: 87,
      players: 2,
    });
    const code = exportTransferCode();
    localStorage.clear();
    _resetHistoryForTests();
    expect(importTransferCode(code)).toEqual({ ok: true, added: 1 });
    expect(getHistory()[0]).toMatchObject({
      opponents: [{ name: "Alex", colour: "coral", cat: "mad-cat", score: 64 }],
      myScore: 87,
      players: 2,
    });
  });

  it("keeps names in any script", () => {
    recordGame({
      code: CODE,
      game: 1,
      result: "W",
      at: 10,
      opponents: [{ name: "Žofie 日本 😺", colour: "coral", cat: "mad-cat", score: 64 }],
      myScore: 87,
      players: 2,
    });
    const code = exportTransferCode();
    localStorage.clear();
    _resetHistoryForTests();
    expect(importTransferCode(code)).toEqual({ ok: true, added: 1 });
    expect(getHistory()[0]?.opponents?.[0]?.name).toBe("Žofie 日本 😺");
  });

  it("merges and never double-counts", () => {
    seed(3);
    const a = exportTransferCode();
    localStorage.clear();
    _resetHistoryForTests();
    seed(3, 2); // games 2..4: overlaps on 2 and 3
    expect(importTransferCode(a)).toEqual({ ok: true, added: 1 });
    expect(importTransferCode(a)).toEqual({ ok: true, added: 0 });
    expect(getHistory()).toHaveLength(4);
  });

  it("ignores garbage and oversized input without throwing", () => {
    seed(2);
    const base = getHistory();
    const bad = [
      "",
      "hello",
      "DT1.",
      "DT1.!!!",
      `DT1.${"A".repeat(70_000)}`,
      `DT1.${btoa("{}")}`,
      `DT1.${btoa(JSON.stringify([["toolongcode-0123456789", 1, 1, 1], ["K7QF2", 1, 2, 1], "x"]))}`,
    ];
    for (const b of bad) expect(importTransferCode(b).ok).toBe(false);
    expect(importTransferCode(undefined as unknown as string).ok).toBe(false);
    expect(getHistory()).toEqual(base);
  });

  it("Settings imports, shows a text message", () => {
    seed(2);
    const code = exportTransferCode();
    localStorage.clear();
    _resetHistoryForTests();
    render(<Settings onClose={vi.fn()} onPanel={vi.fn()} />);
    fireEvent.input(screen.getByLabelText("Import transfer code"), { target: { value: code } });
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(screen.getByRole("status").textContent).toBe("Imported 2 new games.");
    fireEvent.input(screen.getByLabelText("Import transfer code"), {
      target: { value: "<b>x</b>" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(screen.getByRole("status").textContent).toBe("That is not a valid transfer code.");
  });
});

describe("GameOver ties", () => {
  function tied(n: number, winners: number[], totals: number[], names?: string[]) {
    const v = makeGameView({ players: n, winners, totals });
    v.seats = v.seats.map((s, i) => ({
      ...s,
      name: names?.[i] ?? s.name,
      record: {
        wins: winners.includes(i) && winners.length === 1 ? 1 : 0,
        ties: winners.includes(i) && winners.length > 1 ? 1 : 0,
        losses: winners.includes(i) ? 0 : 1,
      },
    }));
    return v;
  }
  const mount = (v: ReturnType<typeof tied>) => {
    recordResult(v);
    return render(
      <GameOver
        view={v}
        rematchBusy={false}
        send={() => true}
        onRematch={() => {}}
        onHome={() => {}}
      />,
    );
  };

  it("single winner: Winner + crown, no tie badge", () => {
    const { container } = mount(tied(3, [0], [9, 5, 2]));
    expect(container.querySelector(".g-winner")?.textContent).toMatch(/^\s*Winner: /);
    expect(container.querySelector(".g-tie-badge")).toBeNull();
    expect(container.querySelector("tr[data-winner] svg title")?.textContent).toBe("Winner");
    expect(getHistory()[0]?.result).toBe("W");
  });

  it("2-way tie among 3: Tie: A & B, badges, ranks 1,1,3", () => {
    const { container } = mount(tied(3, [0, 2], [9, 2, 9], ["Ana", "Cy", "Ben"]));
    expect(container.querySelector(".g-winner")?.textContent).toContain("Tie: Ana & Ben");
    expect(container.querySelectorAll("tbody .g-tie-badge")).toHaveLength(2);
    expect(container.querySelector("tbody svg title")).toBeNull();
    const ranks = [...container.querySelectorAll("tbody .g-rank")].map((e) => e.textContent);
    expect(ranks).toEqual(["1.", "1.", "3."]);
    expect(getHistory()[0]?.result).toBe("T"); // you are seat 0 in the fixture
  });

  it.each([2, 5])("all %i tied: It's a tie!, no crown", (n) => {
    const { container } = mount(
      tied(
        n,
        Array.from({ length: n }, (_, i) => i),
        Array(n).fill(7),
      ),
    );
    expect(container.querySelector(".g-winner")?.textContent).toContain("It's a tie!");
    expect(container.querySelector(".g-winner")?.textContent).not.toContain("Winner");
    expect(container.querySelectorAll("tbody .g-tie-badge")).toHaveLength(n);
    expect(
      [...container.querySelectorAll("tbody .g-rank")].every((e) => e.textContent === "1."),
    ).toBe(true);
  });

  it("long tied names are title-attributed for truncation", () => {
    const long = "Bartholomew-the-Extremely-Long";
    const { container } = mount(tied(3, [0, 1], [9, 9, 1], [long, "Al", "Cy"]));
    const t = container.querySelector(`.g-winner .g-name[title="${long}"]`);
    expect(t).toBeTruthy();
  });
});
