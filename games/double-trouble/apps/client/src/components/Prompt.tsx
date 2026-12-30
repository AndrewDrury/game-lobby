/** What the card asks, in the place of the buttons; the options themselves are on the table. */
import type { ViewMessage } from "@dt/protocol";
import { cardName, decisionText, seatName } from "../game/model";
import { type MessageKey, t, useT } from "../i18n";
import { Card } from "./Card";
import { type Choice, Effect } from "./choice";

export function Prompt({ view, choice }: { view: ViewMessage; choice: Choice }) {
  useT();
  const { decision: d, busy, swap, send } = choice;
  const help =
    d.kind === "swap"
      ? t("chooser.swapPick")
      : d.kind === "take"
        ? t("chooser.takeHelp")
        : d.kind === "bonus"
          ? t("chooser.bonusHelp")
          : t(`help.${d.card}` as MessageKey);
  return (
    <section
      class="ch card"
      aria-label={decisionText(view, d)}
      data-testid="chooser"
      data-kind={d.kind}
    >
      <div class="ch-head">
        {"card" in d ? <Card card={d.card} size="mid" silent /> : null}
        <div class="ch-text">
          <h2 class="ch-title">{decisionText(view, d)}</h2>
          {swap ? (
            <p class="ch-swap" role="status">
              {swap.outcomes.map((o) => (
                <span key={o.seat}>
                  {o.seat === view.you.seat ? t("chooser.you") : seatName(view, o.seat)}{" "}
                  <Effect option={{ outcome: o }} />
                </span>
              ))}
            </p>
          ) : (
            <p class="ch-help muted">
              {d.kind === "target" ? (
                <b>{t(d.seats.includes(d.seat) ? "chooser.tapAny" : "chooser.tapPlayer")} </b>
              ) : null}
              {help}
            </p>
          )}
        </div>
      </div>
      {d.kind === "swap" ? (
        <button
          type="button"
          class="btn btn-primary btn-block"
          disabled={busy || !swap}
          onClick={choice.confirm}
        >
          <span class="g-btn-main">
            {swap
              ? t("chooser.swapBoth", { a: cardName(swap.a.card), b: cardName(swap.b.card) })
              : t("card.swap")}
          </span>
          {swap ? <em class="g-btn-key">{t("keys.cap.draw")}</em> : null}
        </button>
      ) : null}
      {d.kind === "bonus" ? (
        <button
          type="button"
          class="btn btn-primary btn-block"
          data-choice
          disabled={busy}
          onClick={() => send({ type: "bonus", seat: null })}
        >
          {t("chooser.keepBonus")}
        </button>
      ) : null}
    </section>
  );
}
