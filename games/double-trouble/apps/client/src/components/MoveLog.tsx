/** Everything that happened, oldest first; follows new lines unless you scrolled up. */
import type { ViewMessage } from "@dt/protocol";
import { useEffect, useRef } from "preact/hooks";
import { logLines } from "../game/log";
import { seatInfo } from "../game/model";
import { t, useT } from "../i18n";
import { Avatar } from "./Avatar";

const NEAR_PX = 24;

export function MoveLog({ view, heading = true }: { view: ViewMessage; heading?: boolean }) {
  useT();
  const lines = logLines(view);
  const box = useRef<HTMLOListElement>(null);
  const pinned = useRef(true);
  /** Where the list stood when it was last measured: tells scrolling apart from growing. */
  const at = useRef({ top: 0, height: 0 });
  const last = lines[lines.length - 1]?.n;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (pinned.current) el.scrollTop = el.scrollHeight;
    at.current = { top: el.scrollTop, height: el.scrollHeight };
  }, [last]);
  return (
    <section class={`g-log${heading ? " card" : ""}`} aria-label={t("log.title")}>
      {heading ? <h2 class="g-log-title">{t("log.title")}</h2> : null}
      <ol
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          const { top, height } = at.current;
          if (el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR_PX) pinned.current = true;
          else if (el.scrollHeight === height && el.scrollTop < top) pinned.current = false;
          at.current = { top: el.scrollTop, height: el.scrollHeight };
        }}
      >
        {lines.map((l) => (
          <li key={l.n} class={`lg is-${l.tone}`}>
            {l.seat !== null && l.tone !== "round" ? (
              <Avatar profile={seatInfo(view, l.seat)?.profile} size={18} />
            ) : null}
            <span>{l.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
