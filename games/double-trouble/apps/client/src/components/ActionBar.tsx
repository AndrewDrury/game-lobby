/** Draw or stay: both act at once, always in the same place. */
import type { Command } from "@dt/engine";
import type { ViewMessage } from "@dt/protocol";
import { myDecision, signed, waitText } from "../game/model";
import { t, useT } from "../i18n";

export interface ActionBarProps {
  view: ViewMessage;
  /** Sent, waiting for the server. */
  busy: boolean;
  send: (command: Command) => void;
}

export function ActionBar({ view, busy, send }: ActionBarProps) {
  useT();
  const mine = myDecision(view);
  if (mine?.kind !== "turn") {
    return (
      <div class="g-actionbar">
        <button type="button" class="btn g-waiting" disabled>
          <span class="name-clip">{waitText(view)}</span>
        </button>
      </div>
    );
  }
  const line = view.you.seat === null ? [] : (view.game?.players[view.you.seat]?.line ?? []);
  const why = line.includes("zero") ? "action.zero" : line.length === 0 ? "action.empty" : null;
  const points = view.you.seat === null ? 0 : (view.game?.players[view.you.seat]?.points ?? 0);
  return (
    <div class="g-actionbar" data-testid="my-turn">
      {mine.canStay ? (
        <button
          type="button"
          class="btn g-act g-stay"
          disabled={busy}
          onClick={() => send({ type: "stay" })}
        >
          <span class="g-btn-main">
            {t("action.stay")} <b class="num">{points < 0 ? signed(points) : `+${points}`}</b>
          </span>
          <em class="g-btn-key">{t("keys.cap.stay")}</em>
        </button>
      ) : why ? (
        <p class="g-nostay">{t(why)}</p>
      ) : null}
      <button
        type="button"
        class="btn btn-primary g-act g-draw"
        disabled={busy}
        onClick={() => send({ type: "hit" })}
      >
        <span class="g-btn-main">{t("action.draw")}</span>
        <em class="g-btn-key">{t("keys.cap.draw")}</em>
      </button>
    </div>
  );
}
