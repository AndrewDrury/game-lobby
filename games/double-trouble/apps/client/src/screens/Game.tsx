/** The table: top bar, whose turn, opponents, the middle, your cards, and one place to act. */
import type { Command, GameEvent } from "@dt/engine";
import type { ErrorMessage, RematchOffer, ViewMessage } from "@dt/protocol";
import { useEffect, useRef, useState } from "preact/hooks";
import { closePanel, openPanel, useChat } from "../chat/store";
import { ActionBar } from "../components/ActionBar";
import { AwayControls } from "../components/AwayControls";
import { BottomSheet } from "../components/BottomSheet";
import { Button } from "../components/Button";
import { ChatControls, ChatLayer } from "../components/ChatButton";
import { ChoiceContext, useChoice } from "../components/choice";
import { MoveLog } from "../components/MoveLog";
import { MyLine } from "../components/MyLine";
import { Players } from "../components/Players";
import { Prompt } from "../components/Prompt";
import { SelfBadge } from "../components/SelfBadge";
import { GearButton, type Panel, Panels } from "../components/Settings";
import { Stage } from "../components/Stage";
import { TurnBanner } from "../components/TurnBanner";
import { feedback, type Moment } from "../fx/feedback";
import { useGameKeys } from "../fx/keyboard";
import { useWakeLock } from "../fx/wakeLock";
import { isResync, moments, newEvents, playMoments } from "../game/feedback";
import { lastLine } from "../game/log";
import { myDecision, seatName } from "../game/model";
import { useBackGuard } from "../game/useBackGuard";
import { useFlights } from "../game/useFlights";
import { useGameSocket } from "../game/useGameSocket";
import { useViewport } from "../game/useViewport";
import { errorText, t } from "../i18n";
import { getPrefs, setPrefs } from "../prefs";
import { navigate } from "../router";
import { clearView, dismissToast, showToast, useAppState } from "../store";
import "../styles/game.css";

/** The card that ended a round stays in view this long before the scores cover the table. */
export const LAST_CARD_MS = 1600;

/** New buttons ignore taps for this long. */
export const SETTLE_MS = 250;

/** Up to this height the log beside the table is hidden (game.css). */
const LOW_PX = 520;

/** Number keys rest this long when the options change under the player's fingers. */
export const KEYS_MOVED_MS = 900;

function goHome() {
  clearView();
  navigate("home");
}

export function Game({ code }: { code: string }) {
  const [stalled, setStalled] = useState(false);
  /** Counts refused commands, so the buttons come back. */
  const [refused, setRefused] = useState(0);
  useBackGuard(goHome);
  const { view: storeView, status, toast, epoch, rematch, refusal } = useAppState();
  const view = storeView?.code === code ? storeView : null;
  const conn = useGameSocket(code, (e: ErrorMessage) => {
    if (e.command === "play") setRefused((n) => n + 1);
    // Too late by a moment: the new state is already on its way.
    if (e.command === "ready") return;
    showToast(errorText(e.code), "error");
    feedback("error");
  });

  useEffect(() => {
    if (view && view.room.status === "lobby" && !view.game) navigate("waiting", code);
  }, [view?.room.status, view?.game, code]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => dismissToast(toast.id), 4000);
    return () => clearTimeout(timer);
  }, [toast?.id]);

  useEffect(() => {
    setStalled(false);
    if (view) return;
    const timer = setTimeout(() => setStalled(true), 12_000);
    return () => clearTimeout(timer);
  }, [code, !!view]);

  if (!view?.game) {
    return (
      <main class="stack" style={{ paddingTop: "var(--s8)" }}>
        <p class="muted" role="status">
          {stalled
            ? t("conn.stalled")
            : status === "reconnecting"
              ? t("conn.reconnecting")
              : t("conn.joining")}
        </p>
        {stalled ? <Button onClick={goHome}>{t("game.backLobby")}</Button> : null}
      </main>
    );
  }
  return (
    <Board
      key={epoch}
      view={view}
      status={status}
      toast={toast?.kind === "error" ? toast.text : null}
      conn={conn}
      refused={refused}
      rematch={rematch}
      refusal={refusal}
    />
  );
}

export interface BoardProps {
  view: ViewMessage;
  status: string;
  toast: string | null;
  conn: ReturnType<typeof useGameSocket>;
  refused: number;
  rematch?: RematchOffer | null;
  /** Why the last rematch request came to nothing. */
  refusal?: string | null;
}

export function Board({
  view,
  status,
  toast,
  conn,
  refused,
  rematch = null,
  refusal = null,
}: BoardProps) {
  const viewport = useViewport();
  const chat = useChat();
  const [panel, setPanel] = useState<Panel>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [rematchBusy, setRematchBusy] = useState(false);
  const g = view.game as NonNullable<ViewMessage["game"]>;
  const gameOver = g.phase === "GAME_OVER";
  const roundOver = g.phase === "ROUND_END";

  // ---- what is new since the previous view: sound, haptics, flying cards ----
  const seen = useRef<{
    view: ViewMessage;
    fresh: GameEvent[];
    sounds: Moment[];
    /** The round ended before our eyes, not while we were away. */
    ended: boolean;
  } | null>(null);
  if (seen.current?.view.version !== view.version) {
    const before = seen.current?.view ?? null;
    const resync = conn.resyncNext.current || before === null || isResync(before, view);
    conn.resyncNext.current = false;
    seen.current = {
      view,
      fresh: resync || !before ? [] : newEvents(before, view),
      sounds: resync ? [] : moments(before, view),
      ended:
        g.phase !== "PLAYING" &&
        ((!resync && before?.game?.phase === "PLAYING") ||
          (before?.game?.phase === g.phase && (seen.current?.ended ?? false))),
    };
  }
  const now = seen.current;
  useFlights(view.version, now?.fresh ?? []);
  useEffect(() => playMoments(now?.sounds ?? []), [view.version]);
  useEffect(() => {
    const gone = now?.fresh.find((e) => e.type === "left");
    if (gone?.type === "left" && gone.seat !== view.you.seat)
      showToast(t("away.left", { name: seatName(view, gone.seat) }));
  }, [view.version]);
  /** The scores wait a moment, so that everybody sees the last card. */
  const [shownEnd, setShownEnd] = useState<string | null>(null);
  const endKey = g.phase === "PLAYING" ? null : `${g.phase}:${g.round}`;
  useEffect(() => {
    if (endKey === null || !now?.ended) return;
    const timer = setTimeout(() => setShownEnd(endKey), LAST_CARD_MS);
    return () => clearTimeout(timer);
  }, [endKey]);
  const showEnd = endKey !== null && (!now?.ended || shownEnd === endKey);

  // ---- one command per step: a double tap can never draw twice ----
  const [sentStep, setSentStep] = useState<number | null>(null);
  useEffect(() => setSentStep(null), [refused, status]);
  const offline = status !== "online";
  const busy = sentStep === g.step || offline;
  const shownAt = useRef(0);
  const options = JSON.stringify(g.pending);
  useEffect(() => {
    shownAt.current = performance.now();
  }, [g.step, options]);
  // The same question with other options (somebody left): the numbers have moved, so keys wait longer.
  const asked = useRef({ question: "", options: "", keysFrom: 0 });
  const question = g.pending
    ? `${g.pending.kind}:${g.pending.seat}:${"card" in g.pending ? g.pending.card : ""}`
    : "";
  if (asked.current.options !== options) {
    const same = asked.current.question === question && question !== "";
    asked.current = {
      question,
      options,
      keysFrom: same ? performance.now() + KEYS_MOVED_MS : 0,
    };
  }
  const play = (command: Command) => {
    // The second half of a double tap must not hit whatever has just appeared under the finger.
    if (busy || performance.now() - shownAt.current < SETTLE_MS) return;
    if (!conn.send({ type: "play", step: g.step, command })) {
      showToast(t("conn.notConnected"), "error");
      return;
    }
    feedback("press");
    setSentStep(g.step);
  };

  const hadOffer = useRef(rematch?.fromSeatId ?? null);
  useEffect(() => {
    if (hadOffer.current && !rematch) {
      setRematchBusy(false);
    }
    hadOffer.current = rematch?.fromSeatId ?? null;
  }, [rematch]);

  const [late, setLate] = useState<typeof import("../components/lateUi") | null>(null);
  useEffect(() => {
    import("../components/lateUi").then(setLate);
  }, []);
  useWakeLock(!gameOver);
  // A chat left open on the results must not cover the first cards of the next game.
  useEffect(() => {
    if (!gameOver) closePanel();
  }, [gameOver]);
  useEffect(() => {
    if (gameOver) void import("../game/recordResult").then((m) => m.recordResult(view));
  }, [gameOver]);

  const mine = myDecision(view);
  const choice = useChoice(view, busy, play);
  const ready = () => conn.send({ type: "ready" });
  const free = !busy && panel === null;
  useGameKeys({
    draw:
      free && mine?.kind === "turn"
        ? () => play({ type: "hit" })
        : roundOver && showEnd
          ? ready
          : undefined,
    stay: free && mine?.kind === "turn" && mine.canStay ? () => play({ type: "stay" }) : undefined,
    confirm: free && choice?.swap ? () => choice.confirm() : undefined,
    choose: (i) => {
      if (performance.now() < asked.current.keysFrom) return true;
      const button = document.querySelectorAll<HTMLButtonElement>("[data-choice]")[i];
      button?.click();
      return button !== undefined;
    },
    mute: () => setPrefs({ sound: !getPrefs().sound }),
    help: () => setPanel("keys"),
    chat: openPanel,
    emoji: () => document.querySelector<HTMLButtonElement>(".rx-btn")?.click(),
    settings: () => setPanel("settings"),
  });

  const me = view.seats.find((s) => s.seatId === view.you.seatId);
  const myName = me?.name ?? t("player.fallback", { n: (view.you.seat ?? 0) + 1 });
  const RoundSheet = late?.RoundSheet;
  const GameOver = late?.GameOver;
  const IdleNudge = late?.IdleNudge;

  return (
    <div
      class="g-game"
      data-viewport={viewport}
      data-phase={g.phase}
      data-step={g.step}
      data-choosing={
        choice
          ? choice.decision.kind === "target" || choice.decision.kind === "bonus"
            ? "player"
            : "card"
          : undefined
      }
    >
      <header class="g-top">
        <span class="g-code">
          {view.room.name ? <span class="g-code-room">{view.room.name}</span> : null}
          <span class="g-code-turn">
            <i class="g-code-dot"> · </i>
            {t("game.round", { n: g.round })}
          </span>
          {g.brutal ? <span class="g-tag is-bust">{t("mode.brutalShort")}</span> : null}
        </span>
        <span class="row">
          <span
            class={`g-conn is-${status}`}
            role="img"
            aria-label={!offline ? t("game.online") : t("game.reconnecting")}
          />
          <ChatControls send={conn.send} />
          <SelfBadge profile={me?.profile} name={myName} onClick={() => setPanel("profile")} />
          <GearButton onClick={() => setPanel("settings")} />
        </span>
      </header>
      <TurnBanner view={view} offline={offline} />
      <AwayControls view={view} />
      <ChoiceContext.Provider value={choice}>
        <main class="g-main">
          <div class="g-table">
            <Players view={view} />
            <Stage
              view={view}
              onLog={
                viewport === "phone" || innerHeight <= LOW_PX ? () => setLogOpen(true) : undefined
              }
            />
          </div>
          <div class="g-hand">
            <MyLine view={view} />
            {choice ? (
              <Prompt view={view} choice={choice} />
            ) : (
              <ActionBar view={view} busy={busy} send={play} />
            )}
          </div>
          {viewport === "phone" ? null : (
            <aside class="g-side">
              <MoveLog view={view} />
            </aside>
          )}
        </main>
      </ChoiceContext.Provider>
      <p class="sr-only" role="status" aria-live="polite" data-testid="announce">
        {lastLine(view)}
      </p>
      <ChatLayer send={conn.send} myMove={mine !== null} phone={viewport === "phone"} />
      {toast ? <div class="g-toast">{toast}</div> : null}
      {logOpen ? (
        <BottomSheet title={t("log.title")} onClose={() => setLogOpen(false)}>
          <MoveLog view={view} heading={false} />
        </BottomSheet>
      ) : null}
      {IdleNudge ? (
        <IdleNudge
          view={view}
          blocked={busy || panel !== null || logOpen || chat.panelOpen || offline}
        />
      ) : null}
      {roundOver && showEnd && RoundSheet ? <RoundSheet view={view} send={conn.send} /> : null}
      {gameOver && showEnd && GameOver ? (
        <GameOver
          view={view}
          rematchBusy={rematchBusy}
          send={conn.send}
          rematch={rematch}
          refusal={refusal}
          rematchHighlight={rematch !== null && rematch.fromSeatId !== view.you.seatId}
          onRematch={() =>
            rematch && rematch.fromSeatId !== view.you.seatId
              ? conn.send({ type: "rematchAccept" })
              : setRematchBusy(conn.send({ type: "rematchRequest" }))
          }
          onHome={goHome}
        />
      ) : null}
      <Panels
        panel={panel}
        onPanel={setPanel}
        profile={me?.profile}
        name={myName}
        gameCode={view.code}
      />
    </div>
  );
}
