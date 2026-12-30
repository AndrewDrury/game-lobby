/** The middle of the table: the deck, the card everybody is looking at and what just happened. */
import type { ViewMessage } from "@dt/protocol";
import { stageText } from "../game/log";
import { seatName } from "../game/model";
import { t, tn, useT } from "../i18n";
import { Card } from "./Card";

/** A forced run of cards that is still going on ("Four More: 2 to go"). */
function Runs({ view }: { view: ViewMessage }) {
  const runs = (view.game?.running ?? []).filter((r) => r.kind === "four");
  if (runs.length === 0) return null;
  return (
    <ul class="st-runs">
      {runs.map((r, i) => (
        <li key={i} class="st-run" data-testid="run">
          <span>
            {seatName(view, r.seat)}
            {": "}
            {r.left > 0 ? tn("stage.left", r.left) : t("stage.aside")}
          </span>
          {r.aside.map((c, k) => (
            <Card key={k} card={c} size="mini" />
          ))}
        </li>
      ))}
    </ul>
  );
}

export function Stage({ view, onLog }: { view: ViewMessage; onLog?: () => void }) {
  useT();
  const g = view.game;
  if (!g) return null;
  const drawn = [...g.events].reverse().find((e) => e.type === "draw" || e.type === "round");
  const card = g.card ?? (drawn?.type === "draw" ? drawn.card : null);
  const text = stageText(view);
  // Somebody stayed: the last card is old news and steps back.
  const last = g.events[g.events.length - 1]?.type;
  const old = !g.card && (last === "stay" || last === "left");
  return (
    <section class="stage" aria-label={t("stage.aria")}>
      <span
        class="deck"
        role="img"
        aria-label={tn("stage.deck", g.deckCount)}
        title={tn("stage.deck", g.deckCount)}
      >
        <span class="num">{g.deckCount}</span>
      </span>
      <span class={`stage-card${old ? " is-old" : ""}`}>
        {card ? (
          // A new key for every card, so that each one flips in.
          <Card key={g.card ? `act-${g.step}` : `n-${drawn?.n}`} card={card} size="big" silent />
        ) : (
          <span class="cd cd-big is-empty" />
        )}
      </span>
      <div class="stage-text">
        {onLog ? (
          <button type="button" class="stage-last" onClick={onLog} title={t("log.title")}>
            {text}
          </button>
        ) : (
          <p class="stage-last">{text}</p>
        )}
        <Runs view={view} />
      </div>
    </section>
  );
}
