import type { ViewMessage } from "@dt/protocol";
import { useCountdown } from "../game/useCountdown";
import { t, useT } from "../i18n";
import { PauseIcon } from "./icons";

/** The game waits for somebody whose connection dropped, for a limited time that everybody sees. */
export function AwayControls({ view }: { view: ViewMessage }) {
  useT();
  const w = view.waiting;
  const left = useCountdown(w?.ms ?? null, `${w?.seatId}:${view.version}`);
  const name = view.seats.find((s) => s.seatId === w?.seatId)?.name;
  if (!w || !name || w.seatId === view.you.seatId) return null;
  return (
    <p class="g-paused" role="status" data-testid="paused-banner">
      <PauseIcon size={18} />
      <span>{t("away.waiting", { name, n: left ?? 0 })}</span>
    </p>
  );
}
