/**
 * Live play over the game socket (C6): auth, commands, setAway, rematch,
 * presence. GameRoom runs every handler inside its serial queue, and between
 * reading and writing state only storage calls are awaited.
 */
import {
  advance,
  applyCommand,
  type Command,
  canAdvance,
  cpuCommand,
  fromJSON,
  type GameState,
  markSeatLeft,
  pendingSeat,
  safeCommand,
  startNextRound,
  toJSON,
} from "@dt/engine";
import {
  CARD_PACE_MS,
  CLOSE,
  type ClientMessage,
  type ClientMessageType,
  CPU_PACE_MS,
  DEAL_PACE_MS,
  type ErrorCode,
  type ErrorMessage,
  type Profile,
  parseClientMessage,
  ROUND_BREAK_MS,
  type SwitchTo,
} from "@dt/protocol";
import { hashToken, randomInt, tokenHashEquals } from "./crypto";
import type { Env } from "./env";
import { waitingFor } from "./pause";
import { RoomChat } from "./room-chat-ops";
import { findByName, isOnline, recolorCpus, takenColors } from "./room-lobby-ops";
import { RoomRematch } from "./room-rematch-ops";
import type { RoomMeta, RoomStore, SeatRecord } from "./room-store";
import { hooksEnabled } from "./test-hooks";

/** Unauthenticated sockets older than this are closed with 4001. */
export const AUTH_TIMEOUT_MS = 10_000;
/** Invalid frames tolerated before closing with 4008. */
export const MAX_INVALID_FRAMES = 5;
/** Per-socket message cap: this many messages per window, then close 4008. */
export const MAX_MESSAGES = 30;
export const MESSAGE_WINDOW_MS = 10_000;
/** Scripted games can ask for a quicker table; only together with the test hooks. */
function testPace(env: Env): number | null {
  const ms = Number(env.TEST_PACE_MS);
  return hooksEnabled(env) && ms > 0 ? ms : null;
}

export interface PlayAttachment {
  seatId: string | null;
  openedAt: number;
  invalid: number;
  /** Start of the current message-rate window and its count. */
  winStart: number;
  winCount: number;
}

export function getAttachment(ws: WebSocket): PlayAttachment {
  try {
    const a = ws.deserializeAttachment() as Partial<PlayAttachment> | null;
    return {
      seatId: typeof a?.seatId === "string" ? a.seatId : null,
      openedAt: typeof a?.openedAt === "number" ? a.openedAt : 0,
      invalid: typeof a?.invalid === "number" ? a.invalid : 0,
      winStart: typeof a?.winStart === "number" ? a.winStart : 0,
      winCount: typeof a?.winCount === "number" ? a.winCount : 0,
    };
  } catch {
    return { seatId: null, openedAt: 0, invalid: 0, winStart: 0, winCount: 0 };
  }
}

function send(ws: WebSocket, msg: unknown): void {
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // socket is closing; ignore
  }
}

function sendError(
  ws: WebSocket,
  code: ErrorCode,
  command: ClientMessageType | null,
  reason?: string,
): void {
  const msg: ErrorMessage = { type: "error", code, command };
  if (reason !== undefined) msg.reason = reason;
  send(ws, msg);
}

/** Unbinds the seat (so no further views are sent) and closes. */
export function closeWith(ws: WebSocket, code: number, reason: string): void {
  try {
    ws.serializeAttachment({ ...getAttachment(ws), seatId: null });
    ws.close(code, reason);
  } catch {
    // already closed
  }
}

/** Tells the socket why (`kicked` / `sessionEnded`), then closes it with `code`. */
export function endSocket(ws: WebSocket, code: number, type: "kicked" | "sessionEnded"): void {
  send(ws, { type });
  closeWith(ws, code, type);
}

function endSession(ws: WebSocket): void {
  endSocket(ws, CLOSE.SESSION_ENDED, "sessionEnded");
}

type PlayMsg = Extract<ClientMessage, { type: "play" }>;

/** A sole winner gets a win, co-winners (a tie) each get a tie, every other seated player a loss. Mutates `seats`. */
export function tallyRecord(seats: SeatRecord[], winners: readonly number[]): void {
  const won = new Set(winners);
  for (const s of seats) {
    if (s.kind === "cpu") continue;
    if (s.seatIndex === null) continue;
    const r = { ...(s.record ?? { wins: 0, ties: 0, losses: 0 }) };
    if (won.has(s.seatIndex)) {
      if (won.size > 1) r.ties += 1;
      else r.wins += 1;
    } else r.losses += 1;
    s.record = r;
  }
}

export interface PlayDeps {
  /** Read on every use so tests can swap the env. */
  env(): Env;
  storage: DurableObjectStorage;
  store: RoomStore;
  sockets(): WebSocket[];
  now(): number;
  /** Persist (version +1), re-arm the alarm, sync the lobby, broadcast views. */
  commit(meta: RoomMeta, seats: SeatRecord[], state?: string): Promise<void>;
  /** Send views to every authenticated socket without persisting anything. */
  broadcast(meta: RoomMeta, seats: SeatRecord[]): Promise<void>;
  rearm(): Promise<void>;
}

type Loaded = { meta: RoomMeta; seats: SeatRecord[]; me: SeatRecord };

export class RoomPlay {
  private readonly chat: RoomChat;
  private readonly rematchOps: RoomRematch;

  constructor(private readonly d: PlayDeps) {
    this.chat = new RoomChat(
      d.store,
      () => d.sockets(),
      () => d.now(),
    );
    this.rematchOps = new RoomRematch({
      env: () => d.env(),
      storage: d.storage,
      store: d.store,
      sockets: () => d.sockets(),
      now: () => d.now(),
      commit: (m, s, st) => d.commit(m, s, st),
      broadcast: (m, s) => d.broadcast(m, s),
      rearm: () => d.rearm(),
    });
  }

  /** Alarm hook: expire a pending rematch and broadcast the cleared offer. */
  async expireRematch(meta: RoomMeta, seats: SeatRecord[]): Promise<void> {
    const offer = await this.d.store.getRematch();
    if (offer && offer.expiresAt <= this.d.now()) {
      await this.rematchOps.clearExpired(meta, seats);
    }
  }

  private present(seats: SeatRecord[]): SeatRecord[] {
    const sockets = this.d.sockets();
    return seats.filter((s) => s.kind === "human" && !s.left && isOnline(sockets, s.seatId));
  }

  /** Epoch ms of the next step the server takes by itself, or null when it waits for a person. */
  autoAt(meta: RoomMeta, seats: SeatRecord[], state: GameState): number | null {
    if (meta.status !== "playing") return null;
    const since = meta.stepAt ?? 0;
    const present = this.present(seats);
    if (present.length === 0) return null; // nobody is watching: hold the game
    if (state.phase === "ROUND_END") {
      const all = present.every((s) => meta.ready?.includes(s.seatId));
      return all ? since : since + ROUND_BREAK_MS;
    }
    const pace = (ms: number) => since + (testPace(this.d.env()) ?? ms);
    if (canAdvance(state)) {
      // The next card comes up by itself; the pause lets everybody see the one before.
      const last = state.events.at(-1);
      const dealing = last?.type === "round" || (last?.type === "draw" && last.via === "deal");
      return pace(dealing ? DEAL_PACE_MS : CARD_PACE_MS);
    }
    const index = pendingSeat(state);
    const seat = seats.find((s) => s.seatIndex === index);
    if (!seat) return null;
    if (seat.kind === "cpu") return pace(CPU_PACE_MS);
    return waitingFor(meta, seats, this.d.sockets(), state)?.until ?? null;
  }

  /** Takes the automatic step if it is due. Runs from the room's timer and from its alarm. */
  async tick(meta: RoomMeta, seats: SeatRecord[]): Promise<void> {
    const state = await this.loadState();
    if (!state) return;
    const due = this.autoAt(meta, seats, state);
    if (due === null) return;
    if (due > this.d.now()) return this.d.rearm();
    if (state.phase === "ROUND_END") {
      return this.save(meta, seats, startNextRound(state, randomInt));
    }
    if (canAdvance(state)) return this.save(meta, seats, advance(state, randomInt));
    const index = pendingSeat(state);
    if (index === null) return;
    const cpu = seats.find((s) => s.seatIndex === index)?.kind === "cpu";
    const command = cpu ? cpuCommand(state, index, Math.random) : safeCommand(state, index);
    let r = applyCommand(state, index, command, randomInt);
    // A CPU mistake must never stop the game: fall back to the safe legal move.
    if (!r.ok) r = applyCommand(state, index, safeCommand(state, index), randomInt);
    if (r.ok) await this.save(meta, seats, r.state);
    else console.error("automatic step refused", r.error.code);
  }

  /** New socket: unauthenticated until a valid `auth`. */
  open(ws: WebSocket): void {
    const a: PlayAttachment = {
      seatId: null,
      openedAt: this.d.now(),
      invalid: 0,
      winStart: 0,
      winCount: 0,
    };
    ws.serializeAttachment(a);
  }

  /** Closes unauthenticated sockets older than 10 s; returns the next deadline or null. */
  sweepUnauthed(): number | null {
    const now = this.d.now();
    let next: number | null = null;
    for (const ws of this.d.sockets()) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      const a = getAttachment(ws);
      if (a.seatId !== null) continue;
      const deadline = a.openedAt + AUTH_TIMEOUT_MS;
      if (now > deadline) closeWith(ws, CLOSE.NOT_AUTHED, "auth timeout");
      else next = Math.min(next ?? Number.POSITIVE_INFINITY, deadline + 1);
    }
    return next;
  }

  async message(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    this.sweepUnauthed();
    if (ws.readyState !== WebSocket.OPEN) return;
    const att = getAttachment(ws);
    const now = this.d.now();
    if (now - att.winStart >= MESSAGE_WINDOW_MS) {
      att.winStart = now;
      att.winCount = 0;
    }
    att.winCount += 1;
    if (att.winCount > MAX_MESSAGES) {
      closeWith(ws, CLOSE.POLICY_VIOLATION, "rate");
      return;
    }
    ws.serializeAttachment(att);
    const msg = parseClientMessage(raw);
    if (att.seatId === null) {
      if (msg?.type === "auth") await this.auth(ws, att, msg.token);
      else closeWith(ws, CLOSE.NOT_AUTHED, "auth first");
      return;
    }
    if (!msg) {
      att.invalid += 1;
      ws.serializeAttachment(att);
      sendError(ws, "E_INVALID_COMMAND", null);
      if (att.invalid >= MAX_INVALID_FRAMES) closeWith(ws, CLOSE.POLICY_VIOLATION, "invalid");
      return;
    }
    switch (msg.type) {
      case "ping":
        send(ws, { type: "pong" });
        return;
      case "auth":
        sendError(ws, "E_INVALID_COMMAND", "auth", "already authenticated");
        return;
      case "play":
        return this.command(ws, att.seatId, msg);
      case "ready":
        return this.ready(ws, att.seatId);
      case "rematch":
        return this.rematch(ws, att.seatId);
      case "rematchRequest":
        return this.rematchRequest(ws, att.seatId, msg.to);
      case "rematchAccept":
        return this.rematchAccept(ws, att.seatId);
      case "rematchDecline":
        return this.rematchDecline(ws, att.seatId);
      case "profile":
        return this.setProfile(ws, att.seatId, msg.profile, msg.name);
      case "chat":
      case "react": {
        const r = await this.chat.handle(att.seatId, msg);
        if (r === "gone") endSession(ws);
        else if (r) sendError(ws, r.code, msg.type, r.reason);
        return;
      }
    }
  }

  /** Presence: remember when the seat was last connected, then broadcast. */
  async close(ws: WebSocket): Promise<void> {
    const seatId = getAttachment(ws).seatId;
    closeWith(ws, 1000, "bye");
    if (seatId === null) return;
    const meta = await this.d.store.getMeta();
    const seats = await this.d.store.getSeats();
    const seat = seats.find((s) => s.seatId === seatId);
    if (!meta || !seat) return;
    seat.lastSeenAt = this.d.now();
    await this.d.store.putSeatsQuiet(seats);
    await this.d.broadcast(meta, seats);
  }

  private async auth(ws: WebSocket, att: PlayAttachment, token: string): Promise<void> {
    // Hash before reading state.
    const hash = await hashToken(token);
    const meta = await this.d.store.getMeta();
    const seats = await this.d.store.getSeats();
    let me: SeatRecord | undefined;
    for (const s of seats) if (tokenHashEquals(s.tokenHash, hash)) me = s;
    if (!meta || !me) {
      endSession(ws);
      return;
    }
    if (this.present(seats).length === 0 && meta.status === "playing") {
      // The game was held while nobody was here: give the others time to come back too.
      meta.stepAt = this.d.now();
      await this.d.store.putMetaQuiet(meta);
    }
    ws.serializeAttachment({ ...att, seatId: me.seatId });
    // Presence only: no version/lastActivityAt bump, no persist (lastSeenAt is saved on close).
    await this.d.broadcast(meta, seats); // this socket gets its view, everyone presence
    await this.d.rearm(); // the game may have been waiting for this seat
    await this.rematchOps.broadcastOffer(meta, seats);
    send(ws, { type: "chatHistory", messages: await this.chat.history() });
  }

  /** Loads meta + seats and this socket's seat; ends the session if it is gone. */
  private async load(ws: WebSocket, seatId: string): Promise<Loaded | null> {
    const meta = await this.d.store.getMeta();
    const seats = await this.d.store.getSeats();
    const me = seats.find((s) => s.seatId === seatId);
    if (!meta || !me) {
      endSession(ws);
      return null;
    }
    return { meta, seats, me };
  }

  private async loadState(): Promise<GameState | null> {
    const raw = await this.d.store.getState();
    return raw === undefined ? null : fromJSON(raw);
  }

  /** Commits a new game state; tallies the record exactly once per finished game. */
  private async save(meta: RoomMeta, seats: SeatRecord[], state: GameState): Promise<void> {
    meta.stepAt = this.d.now();
    meta.ready = [];
    if (state.phase === "GAME_OVER" && meta.status !== "finished") {
      tallyRecord(seats, state.winners);
      meta.status = "finished";
      meta.finishedAt = this.d.now();
    }
    await this.d.commit(meta, seats, toJSON(state));
  }

  private async command(ws: WebSocket, seatId: string, msg: PlayMsg): Promise<void> {
    const l = await this.load(ws, seatId);
    if (!l) return;
    const state = await this.loadState();
    if (!state || l.meta.status === "lobby" || l.me.seatIndex === null) {
      return sendError(ws, "E_WRONG_PHASE", msg.type);
    }
    // A double tap or a late tap carries an old step number and must not act twice.
    if (msg.step !== state.step) return sendError(ws, "E_STALE_TURN", msg.type);
    const command: Command = msg.command;
    const r = applyCommand(state, l.me.seatIndex, command, randomInt);
    if (!r.ok) return sendError(ws, r.error.code, msg.type, r.error.reason);
    await this.save(l.meta, l.seats, r.state);
  }

  /** "Continue" on the round table: the next round starts once everyone present agrees. */
  private async ready(ws: WebSocket, seatId: string): Promise<void> {
    const l = await this.load(ws, seatId);
    if (!l) return;
    const state = await this.loadState();
    if (state?.phase !== "ROUND_END") return; // a late tap: the round has already started
    if (l.meta.ready?.includes(seatId)) return;
    l.meta.ready = [...(l.meta.ready ?? []), seatId];
    await this.d.commit(l.meta, l.seats);
  }

  /** Commits a seat change; a seat that left takes no further part in the game. */
  async resave(meta: RoomMeta, seats: SeatRecord[]): Promise<void> {
    const state = await this.loadState();
    if (!state || state.phase === "GAME_OVER") return this.d.commit(meta, seats);
    let next = state;
    for (const s of seats) {
      if (s.left && s.seatIndex !== null) next = markSeatLeft(next, s.seatIndex, randomInt);
    }
    if (next === state) return this.d.commit(meta, seats);
    await this.save(meta, seats, next);
  }

  /** Not while a game runs. Colours and names are unique per room; computers give way on colours. */
  private async setProfile(
    ws: WebSocket,
    seatId: string,
    profile: Profile,
    name?: string,
  ): Promise<void> {
    const l = await this.load(ws, seatId);
    if (!l) return;
    if (l.meta.status === "playing") return sendError(ws, "E_WRONG_PHASE", "profile");
    const taken = takenColors(
      l.seats.filter((s) => s.kind !== "cpu"),
      seatId,
    );
    if (taken.includes(profile.color))
      return sendError(ws, "E_COLOUR_TAKEN", "profile", taken.join(","));
    if (name !== undefined) {
      const others = l.seats.filter((s) => s.seatId !== seatId);
      if (findByName(others, name)) return sendError(ws, "E_NAME_TAKEN", "profile");
      l.me.name = name;
    }
    l.me.profile = profile;
    recolorCpus(l.seats);
    await this.d.commit(l.meta, l.seats);
  }

  private async rematch(ws: WebSocket, seatId: string): Promise<void> {
    const l = await this.load(ws, seatId);
    if (!l) return;
    if (!l.me.host) return sendError(ws, "E_NOT_HOST", "rematch");
    const err = await this.rematchOps.request(ws, seatId, l.meta, l.seats);
    if (err) sendError(ws, err, "rematch");
  }

  private async rematchRequest(ws: WebSocket, seatId: string, to?: SwitchTo): Promise<void> {
    const l = await this.load(ws, seatId);
    if (!l) return;
    const err = await this.rematchOps.request(ws, seatId, l.meta, l.seats, to);
    if (err) sendError(ws, err, "rematchRequest");
  }

  private async rematchAccept(ws: WebSocket, seatId: string): Promise<void> {
    const l = await this.load(ws, seatId);
    if (!l) return;
    const err = await this.rematchOps.accept(ws, seatId, l.meta, l.seats);
    if (err) sendError(ws, err, "rematchAccept");
  }

  private async rematchDecline(ws: WebSocket, seatId: string): Promise<void> {
    const l = await this.load(ws, seatId);
    if (!l) return;
    const err = await this.rematchOps.decline(ws, seatId, l.meta, l.seats);
    if (err) sendError(ws, err, "rematchDecline");
  }
}
