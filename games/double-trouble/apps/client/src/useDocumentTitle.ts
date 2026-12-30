import type { ViewMessage } from "@dt/protocol";
import { useEffect, useMemo } from "preact/hooks";
import { reducedMotion } from "./fx/motion";
import { myDecision, seatName, tieInfo } from "./game/model";
import { t } from "./i18n";
import type { Route } from "./router";

const APP = "Double Trouble";
const ALERT_DOT = "●";
const FLASH_MS = 1000;

// i18n-ok: punctuation-only formatting around an already-localized name.
const cap = (name: string) => (name.length > 16 ? `${name.slice(0, 15)}…` : name);
const myTurnNow = (v: ViewMessage): boolean => myDecision(v) !== null;
// i18n-ok: punctuation-only app-title suffix.
const title = (txt: string) => `${txt} — ${APP}`;

function gameTitle(v: ViewMessage): string {
  const g = v.game;
  if (!g) return APP;
  if (g.phase === "GAME_OVER") {
    const { tie, winnerSeats } = tieInfo(v);
    if (tie) return title(t("title.tie"));
    if (v.you.seat !== null && winnerSeats.includes(v.you.seat)) return title(t("title.youWon"));
    return title(t("title.won", { name: cap(seatName(v, winnerSeats[0] ?? 0)) }));
  }
  if (g.phase === "ROUND_END") return title(t("round.title", { n: g.round }));
  const mine = myDecision(v);
  if (mine) return title(t(mine.kind === "turn" ? "title.yourTurn" : "title.yourMove"));
  const seat = g.pending?.seat ?? g.turn;
  return title(
    seat === null
      ? t("game.round", { n: g.round })
      : t("turn.theirs", { name: cap(seatName(v, seat)) }),
  );
}

function waitingTitle(v: ViewMessage | null): string {
  if (!v) return APP;
  return title(t("title.waiting", { players: v.seats.length, max: v.room.maxPlayers }));
}

export function useDocumentTitle(route: Route, view: ViewMessage | null) {
  const base = useMemo(() => {
    if (route.screen === "game" && view) return gameTitle(view);
    if (route.screen === "waiting") return waitingTitle(view);
    return APP;
  }, [route.screen, route.code, view?.version]);

  const flash = route.screen === "game" && view ? myTurnNow(view) : false;
  useEffect(() => {
    let iv: ReturnType<typeof setInterval> | undefined;
    let on = false;
    const apply = () => {
      if (document.hidden && flash) {
        // i18n-ok: punctuation-only alert prefix.
        const alert = title(`${ALERT_DOT} ${t("title.yourTurnAlert")}`);
        if (reducedMotion()) {
          document.title = alert;
          return;
        }
        iv = setInterval(() => {
          on = !on;
          document.title = on ? alert : base;
        }, FLASH_MS);
        document.title = alert;
        return;
      }
      document.title = base;
    };
    const stop = () => {
      if (iv !== undefined) clearInterval(iv);
      iv = undefined;
    };
    const onVis = () => {
      stop();
      apply();
    };
    stop();
    apply();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
      document.title = APP;
    };
  }, [base, flash]);
}
