import type { ViewMessage } from "@dt/protocol";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { feedback } from "../src/fx/feedback";
import { _resetPrefsForTests, setPrefs } from "../src/prefs";
import { getRoomPassword, rememberSubmit } from "../src/remembered";
import { navigate } from "../src/router";
import { _resetMemoryForTests, getSession, saveSession } from "../src/session";
import { _resetStoreForTests, getState } from "../src/store";
import { TOKEN } from "./fixtures";
import { CODE, makeGameView, seatIdOf } from "./fixtures/views";

vi.mock("../src/fx/feedback", () => ({ feedback: vi.fn() }));

class FakeWS {
  static instances: FakeWS[] = [];
  readyState = 0;
  sent: unknown[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string) {
    FakeWS.instances.push(this);
  }
  send(d: string) {
    this.sent.push(JSON.parse(d));
  }
  close() {
    this.readyState = 3;
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  view(v: ViewMessage) {
    this.onmessage?.({ data: JSON.stringify(v) });
  }
  drop(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}
const sock = () => FakeWS.instances[FakeWS.instances.length - 1] as FakeWS;
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

function seatsOffline(v: ViewMessage, idx: number): ViewMessage {
  return {
    ...v,
    seats: v.seats.map((s, i) => (i === idx ? { ...s, online: false } : s)),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(feedback).mockClear();
  FakeWS.instances = [];
  vi.stubGlobal("WebSocket", FakeWS);
  localStorage.clear();
  _resetMemoryForTests();
  _resetStoreForTests();
  _resetPrefsForTests();
  setPrefs({ sound: true, haptics: true, motion: "full" });
  saveSession(CODE, { token: TOKEN, seatId: seatIdOf(0), name: "Andrew", roomName: "Friday dice" });
  navigate("game", CODE);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function connect(first: ViewMessage) {
  render(<App />);
  act(() => {
    sock().open();
    sock().view(first);
  });
}

describe("reconnect", () => {
  it("shows the banner after 1 s, then the fresh view silently", () => {
    connect(makeGameView({ version: 5 }));
    act(() => sock().drop());
    wait(500);
    expect(screen.queryByTestId("conn-banner")).toBeNull();
    wait(600);
    expect(screen.getByTestId("conn-banner").textContent).toBe("Reconnecting…");

    // Backoff elapses, new socket; a card was drawn while we were offline.
    wait(1000);
    expect(FakeWS.instances.length).toBe(2);
    vi.mocked(feedback).mockClear();
    act(() => {
      sock().open();
      sock().view(makeGameView({ version: 6, lines: [["n5", "n8", "n11"]], turn: 1 }));
    });
    expect(sock().sent[0]).toEqual({ type: "auth", token: TOKEN });
    expect(screen.getByTestId("conn-banner").textContent).toBe("Back online");
    expect(getState().view?.version).toBe(6);
    expect(feedback).not.toHaveBeenCalled();
    expect(document.querySelector(".is-flying")).toBeNull();
    expect(document.querySelectorAll("[data-testid='my-line'] .cd")).toHaveLength(3);

    wait(2100);
    expect(screen.queryByTestId("conn-banner")).toBeNull();
  });

  it("gives the buttons back when the connection was lost after a tap", () => {
    connect(makeGameView({ version: 5 }));
    wait(400);
    const draw = () => screen.getByRole("button", { name: /^Draw/ }) as HTMLButtonElement;
    fireEvent.click(draw());
    expect(draw().disabled).toBe(true);
    act(() => sock().drop());
    wait(2000);
    act(() => {
      sock().open();
      sock().view(makeGameView({ version: 5 }));
    });
    expect(draw().disabled).toBe(false);
  });

  it("reconnects immediately when the tab becomes visible", () => {
    connect(makeGameView());
    act(() => sock().drop());
    expect(FakeWS.instances.length).toBe(1);
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(FakeWS.instances.length).toBe(2);
  });
});

describe("session end", () => {
  it("4004 forgets the session, goes home and toasts", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    connect(makeGameView());
    act(() => sock().drop(4004));
    expect(getSession(CODE)).toBeNull();
    expect(window.location.hash).not.toContain(CODE);
    await vi.waitFor(() =>
      expect(getState().toast?.text).toBe(
        "Your session ended (maybe you joined from another device).",
      ),
    );
    expect(screen.getByText(/maybe you joined from another device/)).toBeTruthy();
  });

  it("4004 for a deleted room (404) drops the saved password and says the game ended", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ code: "E_NOT_FOUND" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    rememberSubmit({ code: CODE, name: "Ana", password: "secret" });
    expect(getRoomPassword(CODE)).toBe("secret");
    connect(makeGameView());
    act(() => sock().drop(4004));
    expect(getSession(CODE)).toBeNull();
    expect(getRoomPassword(CODE)).toBe("");
    await vi.waitFor(() => expect(getState().toast?.text).toBe("That game has ended."));
  });
});

describe("waiting for somebody who is offline", () => {
  const offline = () => seatsOffline(makeGameView({ version: 5, turn: 2 }), 2);

  it("names the player and counts down", () => {
    connect({ ...offline(), waiting: { seatId: seatIdOf(2), ms: 60_000, idle: false } });
    expect(screen.getByTestId("paused-banner").textContent).toContain("Dev");
    expect(screen.getByTestId("paused-banner").textContent).toContain("60");
    wait(10_000);
    expect(screen.getByTestId("paused-banner").textContent).toContain("50");
  });

  it("no banner while the game does not wait for that player", () => {
    connect(offline());
    expect(screen.queryByTestId("paused-banner")).toBeNull();
  });
});
