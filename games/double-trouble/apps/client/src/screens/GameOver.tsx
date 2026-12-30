/** Results card over the dimmed table: winners, ranking, every round, Rematch / Back to lobby. */
import type { ClientMessage, RematchOffer, ViewMessage } from "@dt/protocol";
import { type ComponentType, Fragment } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Button } from "../components/Button";
import { EditSelf } from "../components/EditSelf";
import { CrownIcon, TieIcon } from "../components/icons";
import { RematchPopup } from "../components/RematchPopup";
import type { ResultsRevealProps } from "../components/ResultsReveal";
import { RoundsTable, ScoreTable } from "../components/ScoreTable";
import { SwitchGame } from "../components/SwitchGame";
import { useModalTrap } from "../fx/modal";
import { seatName, tieInfo } from "../game/model";
import { celebrationKey, claimCelebration } from "../game/useReveal";
import { t, useT } from "../i18n";
import "../styles/opponents.css";

export interface GameOverProps {
  view: ViewMessage;
  rematchBusy: boolean;
  send: (m: ClientMessage) => boolean;
  rematch?: RematchOffer | null;
  refusal?: string | null;
  onRematch: () => void;
  rematchHighlight?: boolean;
  onHome: () => void;
}

let LoadedReveal: ComponentType<ResultsRevealProps> | null = null;
const revealModule = import("../components/ResultsReveal").then(({ ResultsReveal }) => {
  LoadedReveal = ResultsReveal;
});

/** Dialog over the results: takes focus, closes with Escape or a tap outside. */
function Rounds({ view, onClose }: { view: ViewMessage; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useModalTrap(ref, () => document.querySelector<HTMLElement>(".g-over-actions button"));
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>(".g-final-cards-modal button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);
  return (
    <div class="g-final-cards-backdrop" ref={ref}>
      <button
        type="button"
        class="g-final-cards-dismiss"
        aria-label={t("common.close")}
        onClick={onClose}
      />
      <section
        class="g-final-cards-modal card"
        role="dialog"
        aria-modal="true"
        aria-label={t("over.rounds")}
      >
        <div class="row" style={{ justifyContent: "space-between" }}>
          <h2>{t("over.rounds")}</h2>
          <Button aria-label={t("common.close")} onClick={onClose}>
            ✕
          </Button>
        </div>
        <RoundsTable view={view} />
      </section>
    </div>
  );
}

export function GameOver({
  view,
  rematchBusy,
  send,
  rematch = null,
  refusal = null,
  onRematch,
  rematchHighlight = false,
  onHome,
}: GameOverProps) {
  useT();
  const { winnerSeats, tie, allTied } = tieInfo(view);
  const names = winnerSeats.map((s) => seatName(view, s));
  const [celebrating, setCelebrating] = useState(() => claimCelebration(celebrationKey(view)));
  const [showRounds, setShowRounds] = useState(false);
  const [RevealState, setRevealState] = useState<{
    value: ComponentType<ResultsRevealProps> | null;
  }>(() => ({ value: LoadedReveal }));
  const Reveal = RevealState.value;
  useEffect(() => {
    if (!celebrating || Reveal) return;
    let active = true;
    void revealModule.then(() => active && setRevealState({ value: LoadedReveal }));
    return () => {
      active = false;
    };
  }, [celebrating, Reveal]);
  // An offer needs a clear view.
  useEffect(() => {
    if (rematch) setShowRounds(false);
  }, [rematch !== null]);
  const eligible = view.seats.some(
    (s) => s.seatId === view.you.seatId && s.left !== true && s.kind === "human",
  );
  // "Look first, answer later": the offer stays open behind the Rematch button.
  const [laterFor, setLaterFor] = useState<number | null>(null);
  const later = rematch !== null && laterFor === rematch.expiresAt;
  const actions = (
    <>
      {refusal && !rematch ? (
        <p class="g-refusal" role="status">
          {refusal}
        </p>
      ) : null}
      <Button onClick={() => setShowRounds(true)}>{t("over.rounds")}</Button>
      {eligible ? (
        <div class={rematchHighlight ? "rematch-highlight" : undefined}>
          <Button
            variant="primary"
            busy={rematchBusy}
            onClick={later ? () => setLaterFor(null) : onRematch}
          >
            {t("over.rematch")}
          </Button>
        </div>
      ) : null}
      <Button onClick={onHome}>{t("over.home")}</Button>
    </>
  );
  return (
    <div class="g-backdrop g-over">
      <section
        class="g-panel card g-results-card"
        role="dialog"
        aria-modal="true"
        aria-label={t("over.results")}
      >
        <h2 class="g-winner" data-tie={tie ? (allTied ? "all" : "some") : undefined}>
          {tie ? <TieIcon size={22} /> : <CrownIcon size={22} />}{" "}
          {allTied ? (
            t("over.tieAll")
          ) : (
            <>
              {tie ? t("over.tie") : t("over.winner")}
              {names.map((n, i) => (
                <Fragment key={n}>
                  {i > 0 ? " & " : null}
                  <span class="g-name" title={n}>
                    {n}
                  </span>
                </Fragment>
              ))}
            </>
          )}
        </h2>
        <ScoreTable view={view} />
        <div class="g-over-actions" hidden={celebrating}>
          {actions}
        </div>
        {eligible && !celebrating && !rematch ? (
          <div class="g-between">
            <SwitchGame view={view} send={send} />
            <EditSelf view={view} send={send} />
          </div>
        ) : null}
      </section>
      {celebrating && Reveal ? (
        <Reveal
          view={view}
          onDone={() => {
            setCelebrating(false);
          }}
          actions={actions}
          trap={!rematch}
        />
      ) : null}
      {showRounds ? <Rounds view={view} onClose={() => setShowRounds(false)} /> : null}
      {rematch && !later ? (
        <RematchPopup
          view={view}
          offer={rematch}
          send={send}
          onLater={() => setLaterFor(rematch.expiresAt)}
        />
      ) : null}
    </div>
  );
}
