/**
 * Mounted while a game runs. When the game has been waiting for you for IDLE_NUDGE_MS without a tap,
 * click or key, a notice says what to do
 * and the buttons or options pulse. Any interaction hides it and starts the clock again; a
 * hidden tab pauses it. The card never takes pointer events or focus, so the tap that dismisses it
 * still reaches the table.
 */
import type { ViewMessage } from "@dt/protocol";
import { useEffect, useState } from "preact/hooks";
import { feedback } from "../fx/feedback";
import { decisionText, myDecision } from "../game/model";
import { t } from "../i18n";
import "../styles/nudge.css";

export const IDLE_NUDGE_MS = 12_000;

export interface IdleNudgeProps {
  view: ViewMessage;
  /** Something else owns the screen (a panel, chat, no connection). */
  blocked: boolean;
}

const EVENTS = ["pointerdown", "keydown", "touchstart", "click"] as const;

export default function IdleNudge({ view, blocked }: IdleNudgeProps) {
  const [shown, setShown] = useState(false);
  const mine = myDecision(view);
  const waiting = !blocked && mine !== null;
  useEffect(() => {
    setShown(false);
    if (!waiting) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => clearTimeout(timer);
    const arm = () => {
      stop();
      if (document.visibilityState === "hidden") return;
      timer = setTimeout(() => {
        setShown(true);
        feedback("yourTurn");
      }, IDLE_NUDGE_MS);
    };
    const activity = () => {
      setShown(false);
      arm();
    };
    const visibility = () => {
      if (document.visibilityState === "hidden") {
        stop();
        setShown(false);
      } else arm();
    };
    arm();
    for (const e of EVENTS)
      document.addEventListener(e, activity, { capture: true, passive: true });
    document.addEventListener("visibilitychange", visibility);
    return () => {
      stop();
      for (const e of EVENTS) document.removeEventListener(e, activity, { capture: true });
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [view.game?.step, waiting]);
  if (!shown || !mine || !waiting) return null;
  return (
    <div class="nudge" role="alert" data-testid="idle-nudge">
      <div class="nudge-card">
        <strong class="nudge-title">{t("nudge.title")}</strong>
        <span class="nudge-hint">{decisionText(view, mine)}</span>
      </div>
    </div>
  );
}
