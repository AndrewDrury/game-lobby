/** The table with real engine states: what you may do, what is offered, and what is sent. */
import { applyCommand } from "@dt/engine";
import type { ClientMessage, ViewMessage, ViewPlayer } from "@dt/protocol";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hitText, logLines, stageText } from "../src/game/log";
import { actingSeat, bustRanks, totalBefore, waitText } from "../src/game/model";
import { previewSteal, previewSwap, previewTarget } from "../src/game/preview";
import { _resetHistoryForTests, getHistory } from "../src/history";
import { _resetPrefsForTests } from "../src/prefs";
import { Board, LAST_CARD_MS, SETTLE_MS } from "../src/screens/Game";
import {
  makeGameView,
  makeState,
  act as move,
  type Opts,
  seatIdOf,
  viewOf,
} from "./fixtures/views";

vi.mock("../src/fx/feedback", () => ({ feedback: vi.fn() }));

const send = vi.fn((_: ClientMessage) => true);
const resyncNext = { current: true };
const board = (view: ViewMessage, status = "online") => (
  <Board view={view} status={status} toast={null} conn={{ send, resyncNext }} refused={0} />
);
/** A table whose buttons are ready for a tap. */
function table(o: Opts | ViewMessage) {
  const r = render(board("type" in o ? o : makeGameView(o)));
  vi.advanceTimersByTime(SETTLE_MS + 1);
  return r;
}
const sent = () => send.mock.calls.map(([m]) => (m.type === "play" ? m.command : m));
const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const key = (k: string) => fireEvent.keyDown(document.body, { key: k });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance", "Date"] });
  localStorage.clear();
  _resetPrefsForTests();
  _resetHistoryForTests();
  send.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("your turn", () => {
  it("offers Draw and Stay with the points you would keep", () => {
    table({});
    expect(screen.getByTestId("turn-banner").textContent).toContain("Your turn");
    expect(button(/^Stay/).textContent).toContain("+13");
    fireEvent.click(button(/^Draw/));
    expect(sent()).toEqual([{ type: "hit" }]);
  });

  it("hides Stay when you have to draw", () => {
    table({ lines: [["zero", "n5"], ["n9"], ["n12"]] });
    expect(screen.queryByRole("button", { name: /^Stay/ })).toBeNull();
    key("s");
    expect(send).not.toHaveBeenCalled();
  });

  it("sends one command for a double tap, and none in the first moment", () => {
    render(board(makeGameView()));
    fireEvent.click(button(/^Draw/));
    expect(send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SETTLE_MS + 1);
    fireEvent.click(button(/^Draw/));
    fireEvent.click(button(/^Draw/));
    key("d");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("has keys: Space or D draws, S stays, a held key does nothing more", () => {
    table({});
    fireEvent.keyDown(document.body, { key: " ", repeat: true });
    expect(send).not.toHaveBeenCalled();
    key("s");
    expect(sent()).toEqual([{ type: "stay" }]);
  });

  it("shows the numbers that bust you", () => {
    table({});
    expect(screen.getByTestId("my-line").textContent).toContain("Busts on 5 · 8");
    expect(bustRanks(["lucky13", "n4"])).toEqual([4]);
    expect(bustRanks(["n13", "lucky13"])).toEqual([13]);
    expect(bustRanks(["n13", "n4"])).toEqual([4, 13]);
  });
});

describe("somebody else's turn", () => {
  it("says who acts and when it is your turn, and offers nothing", () => {
    table({ turn: 1 });
    expect(screen.getByTestId("turn-banner").textContent).toContain("Cleo's turn");
    expect(screen.queryByRole("button", { name: /^(Draw|Stay)/ })).toBeNull();
    expect(button("2 players before you").disabled).toBe(true);
    expect(document.querySelector(".op.is-active")?.textContent).toContain("Cleo");
  });

  it("words for every way of waiting", () => {
    expect(waitText(makeGameView({ turn: 2 }))).toBe("You're next");
    expect(waitText(makeGameView({ turn: 1, status: ["stayed"] }))).toBe("You stay with 13");
    expect(waitText(makeGameView({ turn: 1, status: ["busted"] }))).toMatch(/out/);
    // Players who are done do not count.
    expect(waitText(makeGameView({ turn: 1, status: ["active", "active", "stayed"] }))).toBe(
      "You're next",
    );
  });
});

describe("choices are made on the table", () => {
  const options = () =>
    [...document.querySelectorAll<HTMLButtonElement>("[data-choice]")].map((b) =>
      b.getAttribute("aria-label"),
    );
  const drawn = (o: Opts) => viewOf(move(makeState(o), { type: "hit" }));

  it("a minus card: every possible player lights up with the effect", () => {
    table(drawn({ next: ["minus8"], status: ["active", "active", "busted"] }));
    expect(options()).toEqual(["Cleo: 9 → 1", "You: 13 → 5"]);
    expect(document.querySelectorAll(".op.is-option")).toHaveLength(1);
    fireEvent.click(button("Cleo: 9 → 1"));
    expect(sent()).toEqual([{ type: "target", seat: 1 }]);
  });

  it("number keys pick in the order of the table", () => {
    table(drawn({ next: ["minus8"] }));
    key("2");
    expect(sent()).toEqual([{ type: "target", seat: 2 }]);
  });

  it("Steal: the cards of others are the options, with a warning before a bust", () => {
    const s = move(
      move(makeState({ lines: [["n5", "n8"], ["n9", "n8"], ["n12"]], next: ["steal"] }), {
        type: "hit",
      }),
      { type: "target", seat: 0 },
    );
    table(viewOf(s));
    expect(options()).toEqual(["8, Cleo: Bust!", "9, Cleo: 13 → 22", "12, Dev: 13 → 25"]);
    fireEvent.click(button("9, Cleo: 13 → 22"));
    expect(sent()).toEqual([{ type: "card", seat: 1, card: "n9" }]);
  });

  it("Swap: two cards of two players, then the button", () => {
    table(drawn({ next: ["swap"] }));
    const swap = () => screen.getByTestId("chooser").querySelector("button") as HTMLButtonElement;
    expect(swap().disabled).toBe(true);
    fireEvent.click(button("8, You"));
    fireEvent.click(button(/^5, You/)); // replaces the 8
    expect(document.querySelectorAll(".cd-pick.is-on")).toHaveLength(1);
    fireEvent.click(button("12, Dev: 13 → 20"));
    expect(screen.getByTestId("chooser").textContent).toContain("Swap 5 and 12");
    act(() => void vi.advanceTimersByTime(SETTLE_MS));
    key("Enter");
    key(" ");
    expect(sent()).toEqual([
      { type: "swap", a: { seat: 0, card: "n5" }, b: { seat: 2, card: "n12" } },
    ]);
  });

  it("Ruthless bonus: keep it or attack somebody", () => {
    table(
      drawn({
        brutal: true,
        lines: [["n1", "n2", "n3", "n4", "n5", "n6"], ["n9"], ["n12"]],
        next: ["n10"],
      }),
    );
    fireEvent.click(button("Keep +15"));
    expect(sent()).toEqual([{ type: "bonus", seat: null }]);
  });

  it("offers nothing while somebody else chooses", () => {
    const s = move(makeState({ turn: 1, next: ["minus8"] }), { type: "hit" });
    table(viewOf(s));
    expect(options()).toEqual([]);
    expect(screen.getByTestId("turn-banner").textContent).toMatch(/Cleo's turn.*Who gets −8/);
  });
});

describe("what others do to you", () => {
  it("is said in your box until you act again", () => {
    const s = move(move(makeState({ turn: 1, next: ["minus8", "n4"] }), { type: "hit" }), {
      type: "target",
      seat: 0,
    });
    const v = viewOf(s);
    expect(hitText(v)).toBe("Cleo gave you −8");
    table(v);
    expect(screen.getByTestId("hit").textContent).toBe("Cleo gave you −8");
    // Your own card is no news.
    const own = move(move(makeState({ next: ["minus8"] }), { type: "hit" }), {
      type: "target",
      seat: 0,
    });
    expect(hitText(viewOf(own))).toBeNull();
  });

  it("names the card you lost and what else went with it", () => {
    let s = makeState({
      turn: 1,
      lines: [["n11", "n12"], ["unlucky7"], ["n3"]],
      next: ["swap"],
    });
    s = move(s, { type: "hit" });
    s = move(s, { type: "swap", a: { seat: 1, card: "unlucky7" }, b: { seat: 0, card: "n11" } });
    expect(hitText(viewOf(s))).toBe("Cleo swapped your 11 for Wipeout 7: you lost 1 card");
  });
});

describe("a forced run", () => {
  it("names whoever has to draw, not whose turn it was", () => {
    const s = makeState({ turn: 1, next: ["flipFour"] });
    let cur = move(s, { type: "hit" });
    const r = applyCommand(cur, 1, { type: "target", seat: 2 }, () => 0);
    if (!r.ok) throw new Error("refused");
    cur = r.state;
    const v = viewOf(cur);
    expect(actingSeat(v)).toBe(2);
    table(v);
    expect(screen.getByTestId("turn-banner").textContent).toMatch(/Dev has to draw.*4 more cards/);
  });
});

describe("no connection", () => {
  it("switches the buttons off", () => {
    render(board(makeGameView(), "reconnecting"));
    expect(button(/^Draw/).disabled).toBe(true);
  });
});

describe("somebody who takes very long", () => {
  const idle = (seat: number, ms: number) => {
    const v = makeGameView({ turn: seat });
    v.waiting = { seatId: seatIdOf(seat), ms, idle: true };
    return v;
  };
  it("gets a countdown that everybody sees, but not at once", () => {
    render(board(idle(1, 119_000)));
    expect(screen.queryByTestId("paused-banner")).toBeNull();
    cleanup();
    render(board(idle(1, 40_000)));
    expect(screen.getByTestId("paused-banner").textContent).toMatch(/Cleo is taking long.*40 s/);
    cleanup();
    render(board(idle(0, 40_000)));
    expect(screen.getByTestId("paused-banner").textContent).toMatch(/decides for you in 40 s/);
  });
});

describe("previews", () => {
  it("work out points, busts and the wiping seven", () => {
    const v = makeGameView({
      lines: [
        ["n5", "n8"],
        ["n9", "unlucky7"],
        ["n12", "n5"],
      ],
    });
    expect(previewTarget(v, "half", 0)).toMatchObject({ before: 13, after: 6 });
    expect(previewTarget(v, "flipFour", 0)).toBeNull();
    expect(previewSteal(v, 0, { seat: 2, card: "n5" })).toMatchObject({ bust: true, after: 0 });
    expect(previewSteal(v, 0, { seat: 1, card: "unlucky7" })).toMatchObject({ after: 7 });
    expect(previewSwap(v, { seat: 0, card: "n8" }, { seat: 2, card: "n12" })).toMatchObject([
      { seat: 0, after: 17 },
      { seat: 2, after: 13 },
    ]);
  });
});

describe("what happened", () => {
  it("tells it in the log and next to the big card", () => {
    const s = move(makeState({ next: ["n8"] }), { type: "hit" });
    const v = viewOf(s);
    expect(logLines(v).map((l) => l.text)).toContain("Andrew busts with another 8");
    expect(stageText(v)).toBe("Andrew busts with another 8");
    table(v);
    expect(screen.getByTestId("my-line").textContent).toContain("Bust");
    expect(document.querySelectorAll("[data-testid='my-line'] .is-culprit")).toHaveLength(2);
  });
});

describe("the end of a round and of the game", () => {
  const last: Opts = { status: ["active", "busted", "stayed"], totals: [40, 50, 60] };

  it("shows the last card first, then the scores with Continue", async () => {
    const before = makeState(last);
    const { rerender } = render(board(viewOf(before)));
    await act(async () => void (await vi.dynamicImportSettled()));
    const v = viewOf(move(before, { type: "stay" }), { version: 6 });
    expect(v.game?.phase).toBe("ROUND_END");
    expect(totalBefore(v, { ...(v.game?.players[0] as ViewPlayer), seat: 0 })).toBe(40);
    rerender(board(v));
    expect(screen.queryByTestId("round-sheet")).toBeNull();
    act(() => void vi.advanceTimersByTime(LAST_CARD_MS + 10));
    const sheet = screen.getByTestId("round-sheet");
    expect(sheet.textContent).toContain("+13");
    expect(sheet.textContent).toContain("53");
    fireEvent.click(button("Continue"));
    expect(sent()).toEqual([{ type: "ready" }]);
  });

  it("records a finished game once", async () => {
    const v = makeGameView({ winners: [0], totals: [204, 120, 88] });
    const me = v.seats[0] as (typeof v.seats)[number];
    v.seats = [{ ...me, record: { wins: 1, ties: 0, losses: 0 } }, ...v.seats.slice(1)];
    render(board(v));
    vi.useRealTimers();
    await waitFor(() => expect(getHistory()).toHaveLength(1));
    expect(getHistory()[0]).toMatchObject({ result: "W", myScore: 204, players: 3 });
    cleanup();
    render(board(v));
    await new Promise((r) => setTimeout(r, 20));
    expect(getHistory()).toHaveLength(1);
  });
});

describe("the idle nudge", () => {
  it("comes after 12 seconds of silence on your turn only", async () => {
    render(board(makeGameView()));
    await act(async () => void (await vi.dynamicImportSettled()));
    act(() => void vi.advanceTimersByTime(12_100));
    expect(screen.getByTestId("idle-nudge").textContent).toContain("Draw or stay?");
    act(() => void fireEvent.pointerDown(document.body));
    expect(screen.queryByTestId("idle-nudge")).toBeNull();
    cleanup();
    render(board(makeGameView({ turn: 1 })));
    act(() => void vi.advanceTimersByTime(30_000));
    expect(screen.queryByTestId("idle-nudge")).toBeNull();
  });
});
