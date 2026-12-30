/** Between two rounds: the scores, and Continue. The next round also starts by itself. */
import type { ClientMessage, ViewMessage } from "@dt/protocol";
import { useEffect, useRef } from "preact/hooks";
import { seatName } from "../game/model";
import { useCountdown } from "../game/useCountdown";
import { joinNames, t, useT } from "../i18n";
import { RoundTable } from "./ScoreTable";

export function RoundSheet({
  view,
  send,
}: {
  view: ViewMessage;
  send: (m: ClientMessage) => boolean;
}) {
  useT();
  const g = view.game;
  const pause = view.roundBreak;
  const left = useCountdown(pause?.ms ?? null, view.version);
  const ready = pause?.ready.includes(view.you.seatId) ?? false;
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    // On a low screen the list scrolls: start where your own score is in view.
    panel.current?.querySelector(".is-you")?.scrollIntoView?.({ block: "center" });
  }, []);
  if (!g) return null;
  const missing = view.seats.filter(
    (s) => s.kind === "human" && !s.left && s.online && !pause?.ready.includes(s.seatId),
  );
  const bonus = g.result?.bonusSeat ?? null;
  return (
    <div class="g-backdrop g-roundover">
      <section
        ref={panel}
        class="g-panel card"
        aria-label={t("round.title", { n: g.round })}
        data-testid="round-sheet"
      >
        <h2>{t("round.title", { n: g.round })}</h2>
        {bonus !== null ? (
          <p class="g-reason">{t("log.bonus", { name: seatName(view, bonus) })}</p>
        ) : null}
        <RoundTable view={view} />
        <div class="g-over-actions">
          <span class="muted g-next" role="status">
            {ready && missing.length > 0
              ? t("round.waiting", { names: joinNames(missing.map((s) => s.name)), n: left ?? 0 })
              : t("round.next", { n: left ?? 0 })}
          </span>
          <button
            ref={button}
            type="button"
            class="btn btn-primary"
            disabled={ready}
            onClick={() => send({ type: "ready" })}
          >
            {ready ? `${t("round.ready")} ✓` : t("round.continue")}
          </button>
        </div>
      </section>
    </div>
  );
}
