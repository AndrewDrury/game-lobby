/**
 * `?demo`: pick a situation, a screen size and a number of players, and play it. The table sits in
 * a frame, so sizes are real; `?demo&play=<id>` is the table alone. English only: a tool for
 * whoever works on the game, loaded only here.
 */
import { CARD_KEYS, type CardKey } from "@dt/engine";
import { MAX_PLAYERS, MIN_PLAYERS } from "@dt/protocol";
import { useEffect, useRef, useState } from "preact/hooks";
import { applyPrefs } from "../App";
import { cardName } from "../game/model";
import { getPrefs, onPrefs, setPrefs, THEMES, type ThemePref } from "../prefs";
import { GROUPS, SCENARIOS } from "./scenarios";
import { DemoTable, type TableOptions } from "./Table";
import "../styles/polish.css";
import "../styles/game.css";
import "./demo.css";

const SIZES = [
  { name: "Small phone", w: 360, h: 640 },
  { name: "iPhone", w: 390, h: 844 },
  { name: "Phone sideways", w: 844, h: 390 },
  { name: "Tablet", w: 768, h: 1024 },
  { name: "Laptop", w: 1280, h: 800 },
  { name: "Whole window", w: 0, h: 0 },
] as const;
const SPEEDS = [0.5, 1, 2, 6];
const CONTROLS = [
  ["me", "You against computers"],
  ["all", "You play every seat"],
  ["none", "Computers play alone"],
] as const;

function readOptions(q: URLSearchParams): TableOptions {
  const players = Number(q.get("players") ?? 4);
  const control = q.get("control");
  return {
    players: Math.min(MAX_PLAYERS, Math.max(2, Number.isInteger(players) ? players : 4)),
    brutal: q.get("brutal") === "1",
    speed: Number(q.get("speed")) || 1,
    control: control === "all" || control === "none" ? control : "me",
  };
}

export function Demo() {
  useEffect(() => {
    applyPrefs();
    return onPrefs(() => applyPrefs());
  }, []);
  const q = new URLSearchParams(location.search);
  const play = SCENARIOS.find((s) => s.id === q.get("play"));
  if (play) {
    return (
      <div class="app">
        <DemoTable scenario={play} options={readOptions(q)} />
      </div>
    );
  }
  return <Picker />;
}

function Picker() {
  const [id, setId] = useState("turn");
  const [size, setSize] = useState<(typeof SIZES)[number]>(innerWidth < 900 ? SIZES[5] : SIZES[1]);
  const [o, setO] = useState<TableOptions>({ players: 4, brutal: false, speed: 1, control: "me" });
  const [run, setRun] = useState(0);
  const [paused, setPaused] = useState(false);
  const [open, setOpen] = useState(true);
  const frame = useRef<HTMLIFrameElement>(null);
  const sc = SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
  const url = new URL(location.href);
  url.search = new URLSearchParams({
    demo: "",
    play: id,
    players: String(o.players),
    brutal: o.brutal ? "1" : "0",
    speed: String(o.speed),
    control: o.control,
  }).toString();
  const table = () => frame.current?.contentWindow?.demo;
  const start = (next: string) => {
    setId(next);
    setRun((n) => n + 1);
    setPaused(false);
    if (innerWidth < 900) setOpen(false);
  };
  const step = SCENARIOS.findIndex((s) => s.id === id);
  return (
    <div class={`demo${open ? " is-open" : ""}`}>
      <button type="button" class="btn demo-toggle" onClick={() => setOpen(!open)}>
        {open ? "Hide" : "Scenarios"}
      </button>
      <aside class="demo-side">
        <h1>Double Trouble: demo</h1>
        <label>
          Players
          <select
            value={o.players}
            onChange={(e) => setO({ ...o, players: Number(e.currentTarget.value) })}
          >
            {Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i).map(
              (n) => (
                <option key={n}>{n}</option>
              ),
            )}
          </select>
        </label>
        <label>
          Control
          <select
            value={o.control}
            onChange={(e) =>
              setO({ ...o, control: e.currentTarget.value as TableOptions["control"] })
            }
          >
            {CONTROLS.map(([v, text]) => (
              <option key={v} value={v}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <label>
          Speed
          <select
            value={o.speed}
            onChange={(e) => setO({ ...o, speed: Number(e.currentTarget.value) })}
          >
            {SPEEDS.map((n) => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
        </label>
        <label>
          Theme
          <select
            value={getPrefs().theme}
            onChange={(e) => {
              setPrefs({ theme: e.currentTarget.value as ThemePref });
              setRun((n) => n + 1);
            }}
          >
            {THEMES.map((th) => (
              <option key={th}>{th}</option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={o.brutal}
            onChange={(e) => setO({ ...o, brutal: e.currentTarget.checked })}
          />
          Ruthless mode
        </label>
        {GROUPS.map((g) => (
          <section key={g}>
            <h2>{g}</h2>
            {SCENARIOS.filter((s) => s.group === g).map((s) => (
              <button
                key={s.id}
                type="button"
                class={`demo-item${s.id === id ? " is-on" : ""}`}
                data-scenario={s.id}
                onClick={() => start(s.id)}
              >
                <b>{s.name}</b>
                <small>{s.look}</small>
              </button>
            ))}
          </section>
        ))}
      </aside>
      <div class="demo-main">
        <div class="demo-bar">
          <button type="button" class="btn" onClick={() => start(id)}>
            Restart
          </button>
          <button
            type="button"
            class="btn"
            onClick={() => start(SCENARIOS[(step + 1) % SCENARIOS.length]?.id ?? "turn")}
          >
            Next scenario
          </button>
          <button
            type="button"
            class="btn"
            aria-pressed={paused ? "true" : "false"}
            onClick={() => {
              table()?.pause(!paused);
              setPaused(!paused);
            }}
          >
            {paused ? "Go on" : "Pause"}
          </button>
          <select
            aria-label="Next card"
            value=""
            onChange={(e) => {
              table()?.next([e.currentTarget.value as CardKey]);
              e.currentTarget.value = "";
            }}
          >
            <option value="">Next card…</option>
            {CARD_KEYS.map((c) => (
              <option key={c} value={c}>
                {cardName(c)}
              </option>
            ))}
          </select>
          <select
            aria-label="Screen"
            value={size.name}
            onChange={(e) =>
              setSize(SIZES.find((x) => x.name === e.currentTarget.value) ?? SIZES[1])
            }
          >
            {SIZES.map((x) => (
              <option key={x.name}>{x.name}</option>
            ))}
          </select>
        </div>
        <div class="demo-stage">
          <iframe
            ref={frame}
            key={`${url.search}:${run}`}
            src={url.href}
            title={sc?.name ?? ""}
            style={
              size.w
                ? { width: `${size.w}px`, height: `${size.h}px` }
                : { width: "100%", height: "100%" }
            }
          />
        </div>
      </div>
    </div>
  );
}
