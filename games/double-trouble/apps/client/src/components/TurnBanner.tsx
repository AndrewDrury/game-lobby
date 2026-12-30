/** Whose turn it is and what the game waits for: one strip under the top bar. */
import type { ViewMessage } from "@dt/protocol";
import {
  actingSeat,
  drawingSeat,
  myDecision,
  questionText,
  seatInfo,
  seatName,
} from "../game/model";
import { t, useT } from "../i18n";
import { AvatarHover } from "./AvatarHover";

export function TurnBanner({ view, offline = false }: { view: ViewMessage; offline?: boolean }) {
  useT();
  const g = view.game;
  if (!g) return null;
  if (offline) {
    return (
      <section class="g-turnbar is-offline" aria-label={t("turn.aria")} data-testid="turn-banner">
        <span class="g-turnbar-who">{t("conn.reconnecting")}</span>
        <span class="g-turnbar-step" role="status">
          {t("conn.paused")}
        </span>
      </section>
    );
  }
  const mine = myDecision(view) !== null;
  // The person everybody is waiting for, else the one whose turn it is.
  const seat = actingSeat(view);
  const forced = drawingSeat(view) !== null;
  const name = seat === null ? "" : seatName(view, seat);
  const title = mine
    ? t(g.pending?.kind === "turn" ? "turn.yours" : "turn.choose")
    : seat === null
      ? t("game.round", { n: g.round })
      : forced
        ? seat === view.you.seat
          ? t("turn.youDraw")
          : t("turn.draws", { name })
        : t("turn.theirs", { name });
  return (
    <section
      class={`g-turnbar${mine ? " is-mine" : ""}`}
      aria-label={t("turn.aria")}
      data-testid="turn-banner"
    >
      <span class="g-turnbar-who name-clip" title={title}>
        {seat !== null ? (
          <AvatarHover profile={seatInfo(view, seat)?.profile} size={22} name={name} />
        ) : null}{" "}
        {title}
      </span>
      <span class="g-turnbar-step" role="status" aria-live="polite">
        {questionText(view)}
      </span>
    </section>
  );
}
