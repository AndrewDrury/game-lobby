/**
 * End-of-game reveal: points so far, the last round, a hush, then the totals (winner last) over a
 * random full-screen celebration. "Show results" closes it onto the ranking. Rematch and Back to
 * lobby (`actions`) live in the overlay's footer so they are never covered.
 */
import type { Reaction, ViewMessage } from "@dt/protocol";
import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

type CelebrationKind = import("../fx/celebrate").CelebrationKind;
const KINDS = [
  "confetti",
  "lasers",
  "hearts",
  "fireworks",
  "aurora",
  "starfield",
  "disco",
] as const satisfies readonly CelebrationKind[];
const CSS_COUNT: Partial<Record<CelebrationKind, number>> = {
  lasers: 8,
  hearts: 22,
  aurora: 3,
  disco: 6,
};
const CANVAS_KINDS: readonly CelebrationKind[] = ["confetti", "fireworks", "starfield"];
const isCanvasKind = (kind: CelebrationKind) => CANVAS_KINDS.includes(kind);
const frac = (i: number, k: number) =>
  (((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1) + 1) % 1;
const pickCelebration = (rand: () => number = Math.random) =>
  KINDS[Math.min(KINDS.length - 1, Math.floor(rand() * KINDS.length))] as CelebrationKind;

import { feedback } from "../fx/feedback";
import { haptic } from "../fx/haptics";
import { useModalTrap } from "../fx/modal";
import { useReducedMotion } from "../fx/motion";
import { jingleFor, play, playDrumRoll, playJingle, type SoundHandle } from "../fx/sound";
import { seatInfo, seatName, signed, tieInfo } from "../game/model";
import {
  celebrationKey,
  HUSH_MS,
  nonlinearTweenValue,
  PLAYER_STAGGER_MS,
  seededShuffle,
  TOTAL_MS,
  useReveal,
} from "../game/useReveal";
import { t, useT } from "../i18n";
import { getPrefs, onPrefs } from "../prefs";
import { AvatarHover } from "./AvatarHover";
import { Line } from "./Card";
import { CatReaction, seededReaction } from "./CatReaction";
import { CrownIcon, TieIcon } from "./icons";
import { lastRound, rankNumbers, rankPlayers } from "./ScoreTable";
import "../styles/celebration.css";

function Total({ value, reduced, seed }: { value: number; reduced: boolean; seed: number }) {
  const [v, setV] = useState(reduced ? value : 0);
  useEffect(() => {
    if (reduced) return setV(value);
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const elapsed = now - start;
      setV(nonlinearTweenValue(value, elapsed, seed));
      if (elapsed < TOTAL_MS) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced, seed]);
  return (
    <span class="rv-total-num num" data-value={value}>
      {signed(v)}
    </span>
  );
}

function Backdrop({
  kind,
  rand,
  still,
}: {
  kind: CelebrationKind;
  rand?: () => number;
  still: boolean;
}) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (still || !isCanvasKind(kind) || !cv.current) return;
    const canvas = cv.current;
    let stop: (() => void) | undefined;
    void import("../fx/celebrate").then(({ runCanvas }) => {
      stop = runCanvas(canvas, kind, rand);
    });
    return () => stop?.();
  }, [kind, still]);
  if (still) return <div class="rv-fx rv-fx--still" data-celebration={kind} aria-hidden="true" />;
  const n = CSS_COUNT[kind] ?? 0;
  return (
    <div class={`rv-fx rv-fx--${kind}`} data-celebration={kind} aria-hidden="true">
      {isCanvasKind(kind) ? <canvas ref={cv} /> : null}
      {Array.from({ length: n }, (_, i) => (
        <i
          key={i}
          style={{
            "--i": i,
            "--n": n,
            "--x": `${Math.round(frac(i, 1) * 100)}%`,
            "--d": `${(3.5 + frac(i, 2) * 4).toFixed(2)}s`,
            "--w": `${(frac(i, 3) * -6).toFixed(2)}s`,
            "--sz": `${Math.round(18 + frac(i, 4) * 26)}px`,
            "--h": Math.round(frac(i, 5) * 360),
          }}
        >
          {kind === "hearts" ? "♥" : null}
        </i>
      ))}
    </div>
  );
}

/** `?fx=hearts` forces one celebration (QA and screenshots). */
function queryKind(): CelebrationKind | null {
  try {
    const k = new URLSearchParams(location.search).get("fx");
    return KINDS.find((x) => x === k) ?? null;
  } catch {
    return null;
  }
}

export interface ResultsRevealProps {
  view: ViewMessage;
  /** Closes the overlay onto the ranking. */
  onDone: () => void;
  /** Rematch / Back home buttons, always visible in the footer. */
  actions: ComponentChildren;
  /** Tests: fixes the celebration. */
  kind?: CelebrationKind;
  /** False while another dialog (the rematch request) is on top. */
  trap?: boolean;
  rand?: () => number;
}

export function ResultsReveal({
  view,
  onDone,
  actions,
  trap = true,
  kind,
  rand,
}: ResultsRevealProps) {
  useT();
  const reduced = useReducedMotion();
  const { winnerSeats, tie, allTied } = tieInfo(view);
  const ranked = rankPlayers(view);
  const ranks = rankNumbers(ranked);
  const n = ranked.length;
  // Seat order while revealing, so the layout never hints at the winner or jumps when totals land.
  const key = celebrationKey(view);
  const bySeat = seededShuffle(ranked, key);
  const [totalsComplete, setTotalsComplete] = useState(false);
  const [fx] = useState<CelebrationKind>(() => kind ?? queryKind() ?? pickCelebration(rand));
  const [reaction] = useState<Reaction>(() => seededReaction(key));
  const sounds = useRef<SoundHandle[]>([]);
  const stopSounds = () => {
    for (const h of sounds.current) h.stop();
    sounds.current = [];
  };
  const keep = (h: SoundHandle | null) => {
    if (h) sounds.current.push(h);
  };
  const r = useReveal(n, reduced, {
    drop: () => {
      play("land");
      haptic("land");
    },
    hush: () => keep(playDrumRoll(HUSH_MS / 1000 + 0.4)),
    total: (i) => {
      stopSounds();
      if (i === n - 1) {
        keep(playJingle(jingleFor(key)));
        haptic("success");
      } else {
        play("reveal");
        haptic("medium");
      }
    },
  });
  useEffect(() => {
    if (reduced || r.totals < n) return;
    const timer = setTimeout(() => setTotalsComplete(true), TOTAL_MS);
    return () => clearTimeout(timer);
  }, [r.totals, n, reduced]);
  const done = r.phase === "done";
  const allIn = done || totalsComplete;
  // Once every total is in, the cards glide to their places in the ranking.
  const list = useRef<HTMLOListElement>(null);
  const places = useRef(new Map<Element, number[]>());
  useLayoutEffect(() => {
    const before = places.current;
    places.current = new Map(
      [...(list.current?.children ?? [])].map((el) => {
        const { offsetLeft: x, offsetTop: y } = el as HTMLElement;
        const [px = x, py = y] = before.get(el) ?? [];
        if (!reduced && (px !== x || py !== y))
          el.animate?.([{ translate: `${px - x}px ${py - y}px` }, { translate: "0 0" }], {
            duration: 700,
            easing: "cubic-bezier(0.3, 1.2, 0.4, 1)",
          });
        return [el, [x, y]];
      }),
    );
  }, [allIn, n]);
  // Without the show there are no totals to count up, but the end still makes a sound.
  useEffect(() => {
    if (reduced) feedback(winnerSeats.includes(view.you.seat ?? Number.NaN) ? "win" : "gameEnd");
  }, []);
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  // Tab stays inside, the page behind is inert, and focus lands on Rematch (or Back home) on close.
  useModalTrap(
    rootRef,
    () => document.querySelector<HTMLElement>(".g-over-actions .btn, .g-over-actions button"),
    trap,
  );
  useEffect(() => {
    const off = onPrefs(() => {
      if (!getPrefs().sound) stopSounds();
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && done) onDone();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      off();
      document.removeEventListener("keydown", onKey);
      stopSounds();
    };
  }, [done]);
  // Keep keyboard focus on the primary control.
  useEffect(() => {
    (btnRef.current ?? rootRef.current)?.focus();
  }, [done]);

  const name = (p: (typeof ranked)[number]) => seatName(view, p.seat);
  const winners = ranked.filter((p) => winnerSeats.includes(p.seat));
  const heading = allTied
    ? t("over.tieAll")
    : tie
      ? t("over.tie") + winners.map(name).join(" & ")
      : winners[0]
        ? name(winners[0])
        : "";
  const title = allIn ? heading : t("celebrate.scores");
  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      class={`cel rv${reduced ? " is-reduced" : ""}`}
      data-testid="celebration"
      data-phase={r.phase}
      data-celebration={fx}
      role="dialog"
      aria-modal="true"
      aria-label={t("celebrate.label")}
    >
      {allIn || r.phase === "totals" ? <Backdrop kind={fx} rand={rand} still={reduced} /> : null}
      <div class="rv-stage">
        <div class="rv-cat rv-cat--top" aria-hidden="true" data-testid="celebration-cat">
          <CatReaction id={reaction} size={180} caption={false} />
        </div>
        <h2
          class={`rv-title${allIn ? " is-win" : ""}${r.phase === "hush" ? " is-hush" : ""}`}
          data-testid="rv-title"
          aria-live="polite"
        >
          {allIn ? tie ? <TieIcon size={30} /> : <CrownIcon size={30} /> : null}
          <span class="rv-title-text">{title}</span>
        </h2>
        <ol class="rv-cards" ref={list}>
          {(allIn && !reduced ? ranked : bySeat).map((p) => {
            const i = ranked.indexOf(p);
            const pos = bySeat.indexOf(p);
            const order = n - 1 - i; // total order: last place first, winner last
            const stag = `${pos * PLAYER_STAGGER_MS}ms`;
            const showTotal = r.totals > order;
            const win = allIn && winnerSeats.includes(p.seat);
            const { total } = p;
            const last = lastRound(view, p.seat);
            const nm = name(p);
            return (
              <li
                key={p.seat}
                class={`rv-card${showTotal ? " has-total" : ""}${win ? " is-winner" : ""}${p.seat === view.you.seat ? " is-you" : ""}`}
                data-testid="rv-card"
                data-seat={p.seat}
                data-order={order}
                style={{ "--p": stag }}
                aria-label={
                  allIn ? t("over.sumAria", { name: nm, before: total - last, last, total }) : nm
                }
              >
                <span class="rv-who">
                  <span class="num rv-rank">{allIn ? `${ranks[i]}.` : ""}</span>
                  <AvatarHover profile={seatInfo(view, p.seat)?.profile} size={32} name={nm} />
                  <span class="rv-name g-name" title={nm}>
                    {nm}
                  </span>
                  {showTotal && win ? (
                    tie ? (
                      <span class="rv-badge">
                        <TieIcon size={14} /> {t("table.tie")}
                      </span>
                    ) : (
                      <CrownIcon size={18} title={t("table.winner")} />
                    )
                  ) : null}
                </span>
                <span class="rv-pills" aria-hidden="true">
                  <span class={`rv-pill${r.step > 0 ? " is-in" : ""}`} data-step={0}>
                    <small>{t("over.before")}</small> {signed(total - last)}
                  </span>
                  <span class={`rv-pill rv-last${r.step > 1 ? " is-in" : ""}`} data-step={1}>
                    <small>{t("over.last")}</small> {last < 0 ? signed(last) : `+${last}`}
                  </span>
                </span>
                <span class={`rv-line${r.step > 1 ? " is-in" : ""}`} aria-hidden="true">
                  <Line player={p} size="mini" />
                </span>
                <span class="rv-total" aria-hidden="true">
                  {showTotal ? (
                    <Total value={total} reduced={reduced} seed={key.length * 31 + p.seat} />
                  ) : (
                    <span class="rv-total-num rv-q">?</span>
                  )}
                  <span class="rv-total-cap">{t("table.total")}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <div class="rv-foot">
        <div class="rv-actions">{actions}</div>
        {/* Always there, so that nothing moves when it appears. */}
        <button
          type="button"
          class={`btn rv-show${done ? " is-in" : ""}`}
          ref={btnRef}
          data-testid={done ? "rv-show" : undefined}
          disabled={!done}
          onClick={onDone}
        >
          {t("celebrate.showResults")}
        </button>
      </div>
    </div>
  );
}
