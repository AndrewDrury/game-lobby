import { IDLE_WARN_MS, type ViewMessage } from "@dt/protocol";
import { useCountdown } from "../game/useCountdown";
import { t, useT } from "../i18n";
import { PauseIcon } from "./icons";

/** The game waits for somebody whose connection dropped, for a limited time that everybody sees. */
export function AwayControls({ view }: { view: ViewMessage }) {
  useT();
  const w = view.waiting;
  const left = useCountdown(w?.ms ?? null, `${w?.seatId}:${view.version}`);
  const name = view.seats.find((s) => s.seatId === w?.seatId)?.name;
  if (!w || !name) return null;
  const mine = w.seatId === view.you.seatId;
  // Somebody who is only thinking gets time before a clock appears; your own clock is no news
  // when you were away, because then you do not see it.
  if (w.idle ? (left ?? 0) * 1000 > IDLE_WARN_MS : mine) return null;
  return (
    <p class="g-paused" role="status" data-testid="paused-banner">
      <PauseIcon size={18} />
      <span>
        {t(mine ? "away.hurry" : w.idle ? "away.idle" : "away.waiting", { name, n: left ?? 0 })}
      </span>
    </p>
  );
}
