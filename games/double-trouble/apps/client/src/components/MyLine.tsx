/** Your own cards, what they are worth, and which numbers would bust you. */
import { BONUS_CARDS } from "@dt/engine";
import type { ViewMessage } from "@dt/protocol";
import { hitText } from "../game/log";
import { actingSeat, bustRanks, myDecision, numberCount, tablePlayers } from "../game/model";
import { t, useT } from "../i18n";
import { Line } from "./Card";
import { SeatOption, useOptions } from "./choice";
import { Points, StateTag } from "./Players";
import { usePrefs } from "./Settings";

export function MyLine({ view }: { view: ViewMessage }) {
  useT();
  const { showOdds } = usePrefs();
  const choice = useOptions();
  const me = tablePlayers(view).find((p) => p.seat === view.you.seat);
  if (!me) return null;
  const option = choice?.seat(me.seat);
  const active = me.status === "active" && view.game?.phase === "PLAYING";
  const ranks = active ? bustRanks(me.line) : [];
  // The card that busts you does not count towards the seven.
  const cards = numberCount(me.line) - (me.status === "busted" ? 1 : 0);
  const hit = hitText(view);
  return (
    <section
      class={`me card${me.status === "busted" ? " is-out" : ""}${myDecision(view) || actingSeat(view) === me.seat ? " is-active" : ""}${option ? " is-option" : ""}`}
      aria-label={t("me.aria")}
      data-testid="my-line"
      data-line={me.seat}
      data-status={me.status}
    >
      {option && choice ? <SeatOption option={option} busy={choice.busy} /> : null}
      <div class="me-head">
        <h2 class="me-title">{t("me.title")}</h2>
        <StateTag view={view} player={me} />
        <Points view={view} player={me} goal />
      </div>
      <div class="me-cards">
        {me.line.length + me.after.length > 0 ? (
          <Line player={me} size="mid" />
        ) : (
          <span class="muted">{t("me.empty")}</span>
        )}
      </div>
      {hit ? (
        <p key={hit} class="me-hit" data-testid="hit">
          {hit}
        </p>
      ) : null}
      <p class="me-foot">
        <span
          class="me-count"
          role="img"
          aria-label={t("me.countAria", { n: cards, max: BONUS_CARDS })}
        >
          {Array.from({ length: BONUS_CARDS }, (_, i) => (
            <i key={i} class={i < cards ? "is-on" : ""} />
          ))}
          <span class="num">
            {cards}/{BONUS_CARDS}
          </span>
        </span>
        {ranks.length > 0 ? (
          <span class="me-risk">
            {t("me.risk", { ranks: ranks.join(" · ") })}
            {showOdds ? <b class="num"> {t("me.odds", { n: view.you.bust })}</b> : null}
          </span>
        ) : null}
      </p>
    </section>
  );
}
