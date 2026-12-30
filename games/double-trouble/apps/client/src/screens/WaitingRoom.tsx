import type { ClientMessage } from "@dt/protocol";
import { MAX_PLAYERS, type MaxPlayers, MIN_PLAYERS, type ViewMessage } from "@dt/protocol";
import { useEffect, useRef, useState } from "preact/hooks";
import { ApiError, addCpu, kickSeat, leaveGame, patchRoom, removeCpu, startGame } from "../api";
import { resetChat, routeChat, routeChatError } from "../chat/store";
import { Button } from "../components/Button";
import { ChatControls, ChatLayer } from "../components/ChatButton";
import { InviteButton } from "../components/CopyButton";
import { Dialog } from "../components/Dialog";
import { FieldError, requestErrorText } from "../components/Field";
import { ProfileField } from "../components/ProfileField";
import { RoomSettings } from "../components/RoomSettings";
import { type Seat, SeatList } from "../components/SeatList";
import { SelfBadge } from "../components/SelfBadge";
import { type Panel, Panels } from "../components/Settings";
import { feedback } from "../fx/feedback";
import { clockTime, t, tn, useT } from "../i18n";
import { rememberProfile } from "../remembered";
import { forgetRoom, toastSessionEnded } from "../roomEnd";
import { navigate } from "../router";
import { getSession } from "../session";
import { applyView, clearView, getState, setStatus, showToast, useAppState } from "../store";
import { type EndReason, GameSocket } from "../ws";

/** Label for the host's Start button. */
export function startLabel(players: number): string {
  const need = MIN_PLAYERS - players;
  return need > 0 ? tn("waiting.start.need", need) : t("waiting.start.go");
}

export interface WaitingRoomProps {
  code: string;
}

type Confirm = { kind: "leave" } | { kind: "kick"; seat: Seat } | null;

/** Lobby of one game: invite, live seats, host controls, leave. */
export function WaitingRoom({ code }: WaitingRoomProps) {
  useT();
  const session = getSession(code);
  const token = session?.token ?? "";
  const { view: storeView } = useAppState();
  const view: ViewMessage | null = storeView?.code === code ? storeView : null;
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const done = useRef(false);
  const sock = useRef<GameSocket | null>(null);
  const send = (m: ClientMessage) => sock.current?.send(m) ?? false;
  const seen = useRef<Set<string> | null>(null);

  /** Leave this screen for home for good (kicked, session ended, left). */
  const exitHome = (toast: string | null) => {
    if (done.current) return;
    done.current = true;
    forgetRoom(code);
    clearView();
    navigate("home");
    if (toast) showToast(toast);
  };

  /** The server ended our session: say whether the whole game is gone. */
  const exitEnded = () => {
    if (done.current) return;
    exitHome(null);
    void toastSessionEnded(code, token);
  };

  useEffect(() => {
    done.current = false;
    if (!session) {
      exitHome(null);
      return;
    }
    if (getState().view?.code !== code) clearView();
    const socket = new GameSocket();
    sock.current = socket;
    const offMsg = socket.onMessage((msg) => {
      if (msg.type === "view") applyView(msg);
      else if (routeChat(msg) || routeChatError(msg)) return;
      else if (msg.type === "kicked") exitHome(t("toast.kicked"));
      else if (msg.type === "sessionEnded") exitEnded();
    });
    const offStatus = socket.onStatus((status, reason?: EndReason) => {
      if (done.current) return;
      setStatus(status);
      if (reason === "kicked") exitHome(t("toast.kicked"));
      else if (reason === "sessionEnded" || reason === "notAuthed") exitEnded();
    });
    socket.connect(code, session.token);
    return () => {
      resetChat();
      sock.current = null;
      offMsg();
      offStatus();
      socket.close();
    };
    // The session is read once per code; a new code remounts via `key`.
  }, [code]);

  // The host started the game: everyone moves to the game screen.
  const status = view?.room.status;
  useEffect(() => {
    if (status && status !== "lobby" && !done.current) navigate("game", code);
  }, [status, code]);

  // A soft blip when someone new sits down (not for the seats already there).
  const seatIds = view?.seats.map((s) => s.seatId).join(",") ?? null;
  useEffect(() => {
    if (seatIds === null) return;
    const ids = seatIds.split(",");
    if (seen.current && ids.some((id) => !seen.current?.has(id))) feedback("join");
    seen.current = new Set(ids);
  }, [seatIds]);

  if (!session) return null;

  const run = async (fn: () => Promise<void>, inDialog: boolean) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setDialogError(null);
    try {
      await fn();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        exitHome(t("toast.ended"));
        return;
      }
      (inDialog ? setDialogError : setError)(requestErrorText(err));
    } finally {
      if (!done.current) setBusy(false);
    }
  };

  const onStart = () => run(() => startGame(code, token), false);
  const onKick = (seat: Seat) =>
    run(async () => {
      await kickSeat(code, token, { seatId: seat.seatId });
      setConfirm(null);
    }, true);
  const onLeave = () =>
    run(async () => {
      done.current = true; // our own socket close is not a "session ended"
      try {
        await leaveGame(code, token);
      } catch (err) {
        done.current = false;
        throw err;
      }
      done.current = false;
      exitHome(null);
    }, true);

  const closeDialog = () => {
    setConfirm(null);
    setDialogError(null);
  };

  const isHost = view?.you.host ?? false;
  const mine = view?.seats.find((s) => s.seatId === view.you.seatId);
  const players = view?.seats.length ?? 0;
  const cpus = view?.seats.filter((seat) => seat.kind === "cpu").length ?? 0;
  const maxPlayers = view?.room.maxPlayers ?? 0;
  const lockedUntil = view?.room.joinLockedUntil ?? null;
  const [, setNow] = useState(0);
  // Re-render when the join lock expires so the warning disappears.
  useEffect(() => {
    if (lockedUntil === null) return;
    const ms = lockedUntil - Date.now();
    if (ms <= 0) return;
    const t = setTimeout(() => setNow(Date.now()), ms + 50);
    return () => clearTimeout(t);
  }, [lockedUntil]);
  const showLock = isHost && lockedUntil !== null && lockedUntil > Date.now();
  const onAddCpu = () => run(() => addCpu(code, token, { count: 1 }), false);
  const onSeats = (n: number) =>
    run(() => patchRoom(code, token, { maxPlayers: n as MaxPlayers }), false);
  const onRemoveCpu = () => run(() => removeCpu(code, token, { count: 1 }), false);

  return (
    <main class="stack wr" style={{ paddingBlock: "var(--s6)" }}>
      <div class="row wr-top">
        <h1 style={{ fontSize: "var(--fs-title)", overflowWrap: "anywhere" }}>
          {view?.room.name || session.roomName || t("waiting.title")}
        </h1>
        <span class="row">
          {view ? <ChatControls send={send} /> : null}
          <SelfBadge
            profile={mine?.profile}
            name={mine?.name ?? session.name}
            onClick={() => setPanel("profile")}
          />
          <Button onClick={() => setConfirm({ kind: "leave" })}>{t("waiting.leave")}</Button>
        </span>
      </div>
      {view ? <ChatLayer send={send} /> : null}
      {view?.room.brutal ? (
        <p class="card" data-testid="brutal">
          <strong>{t("mode.brutal")}</strong> {t("mode.brutalHint")}
        </p>
      ) : null}

      <div class="wr-cols">
        <div class="stack">
          {showLock && lockedUntil !== null ? (
            <p role="alert" class="card" style={{ color: "var(--danger)" }}>
              {t("waiting.locked", { time: clockTime(lockedUntil) })}
            </p>
          ) : null}

          <section class="card stack" aria-label={t("waiting.players")}>
            <h2 style={{ fontSize: "var(--fs-large)" }}>
              {t("waiting.players")}{" "}
              {view ? (
                <span class="num muted">
                  {players} / {maxPlayers}
                </span>
              ) : null}
            </h2>
            {view ? (
              <SeatList
                seats={view.seats}
                youSeatId={view.you.seatId}
                isHost={isHost}
                onKick={(seat) => {
                  setDialogError(null);
                  setConfirm({ kind: "kick", seat });
                }}
              />
            ) : (
              <p class="muted">{t("conn.connecting")}</p>
            )}
            {view && isHost ? (
              <div class="row" style={{ justifyContent: "space-between", gap: "var(--s2)" }}>
                <span class="muted">{tn("waiting.seats", maxPlayers)}</span>
                <span class="row" style={{ gap: "var(--s1)" }}>
                  <Button
                    aria-label={t("waiting.fewerSeats")}
                    disabled={maxPlayers <= Math.max(MIN_PLAYERS, players) || busy}
                    onClick={() => onSeats(maxPlayers - 1)}
                  >
                    −
                  </Button>
                  <Button
                    aria-label={t("waiting.moreSeats")}
                    disabled={maxPlayers >= MAX_PLAYERS || busy}
                    onClick={() => onSeats(maxPlayers + 1)}
                  >
                    +
                  </Button>
                </span>
              </div>
            ) : null}
            {view && isHost ? (
              <div class="row" style={{ justifyContent: "space-between", gap: "var(--s2)" }}>
                <span class="muted">{tn("waiting.cpuCount", cpus)}</span>
                <span class="row" style={{ gap: "var(--s1)" }}>
                  <Button disabled={cpus === 0 || busy} onClick={onRemoveCpu}>
                    {t("waiting.removeCpu")}
                  </Button>
                  <Button disabled={players >= maxPlayers || busy} onClick={onAddCpu}>
                    {t("waiting.addCpu")}
                  </Button>
                </span>
              </div>
            ) : null}
          </section>

          {view ? (
            isHost ? (
              <Button
                variant="primary"
                block
                busy={busy && !confirm}
                disabled={players < MIN_PLAYERS}
                onClick={onStart}
              >
                {startLabel(players)}
              </Button>
            ) : (
              <p class="muted" role="status">
                {t("waiting.waitingHost")}
              </p>
            )
          ) : null}
          <FieldError text={error} />

          <section class="card stack" aria-label={t("waiting.inviteAria")}>
            <InviteButton code={code} token={token} />
            <p class="muted" style={{ fontSize: "var(--fs-small)" }}>
              {t("waiting.inviteNote")}
            </p>
          </section>

          {view && isHost ? (
            <RoomSettings
              code={code}
              token={token}
              roomName={view.room.name}
              listed={view.room.listed}
            />
          ) : null}
        </div>
        <div class="stack">
          {" "}
          {view ? (
            <section class="card" aria-label={t("profile.title")}>
              {mine?.profile ? (
                <ProfileField
                  value={mine.profile}
                  taken={view.seats
                    .filter((s) => s !== mine && !s.left)
                    .map((s) => s.profile?.color ?? "")}
                  onChange={(p) => {
                    send({ type: "profile", profile: p });
                    rememberProfile(p);
                  }}
                />
              ) : null}
            </section>
          ) : null}
        </div>
      </div>
      {confirm?.kind === "leave" ? (
        <Dialog title={t("waiting.leaveTitle")} onClose={closeDialog}>
          <p>{t("waiting.leaveBody")}</p>
          <FieldError text={dialogError} />
          <div class="row" style={{ justifyContent: "flex-end" }}>
            <Button onClick={closeDialog}>{t("common.cancel")}</Button>
            <Button variant="primary" busy={busy} onClick={onLeave}>
              {t("waiting.leaveGame")}
            </Button>
          </div>
        </Dialog>
      ) : null}
      {confirm?.kind === "kick" ? (
        <Dialog title={t("waiting.removeTitle", { name: confirm.seat.name })} onClose={closeDialog}>
          <p>{t("waiting.removeBody")}</p>
          <FieldError text={dialogError} />
          <div class="row" style={{ justifyContent: "flex-end" }}>
            <Button onClick={closeDialog}>{t("common.cancel")}</Button>
            <Button variant="primary" busy={busy} onClick={() => onKick(confirm.seat)}>
              {t("waiting.remove")}
            </Button>
          </div>
        </Dialog>
      ) : null}
      <Panels
        panel={panel}
        onPanel={setPanel}
        profile={mine?.profile}
        name={mine?.name ?? session.name}
        editable
        onProfile={(profile) => {
          send({ type: "profile", profile });
          rememberProfile(profile);
        }}
      />
    </main>
  );
}
