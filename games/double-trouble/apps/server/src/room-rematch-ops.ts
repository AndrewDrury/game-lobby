import { fromJSON } from "@dt/engine";
import type { ErrorCode, RematchOffer, SwitchTo } from "@dt/protocol";
import { MIN_PLAYERS, REMATCH_OFFER_TTL_MS, REMATCH_RATE_MS } from "@dt/protocol";
import type { Env } from "./env";
import { isOnline } from "./room-lobby-ops";
import { cpuSeat, startLobbyGame } from "./room-start";
import type { RoomMeta, RoomStore, SeatRecord } from "./room-store";

export interface RematchDeps {
  env: () => Env;
  storage: DurableObjectStorage;
  store: RoomStore;
  sockets: () => WebSocket[];
  now: () => number;
  commit: (meta: RoomMeta, seats: SeatRecord[], state?: string) => Promise<void>;
  broadcast: (meta: RoomMeta, seats: SeatRecord[]) => Promise<void>;
  rearm: () => Promise<void>;
}

function seatIdOf(ws: WebSocket): string | null {
  try {
    const a = ws.deserializeAttachment() as { seatId?: unknown } | null;
    return typeof a?.seatId === "string" ? a.seatId : null;
  } catch {
    return null;
  }
}

function send(ws: WebSocket, msg: unknown): void {
  try {
    ws.send(JSON.stringify(msg));
  } catch {}
}

export class RoomRematch {
  private readonly requests = new Map<string, number>();

  constructor(private readonly d: RematchDeps) {}

  eligible(seats: SeatRecord[]): SeatRecord[] {
    return seats.filter(
      (s) =>
        s.seatIndex !== null &&
        s.left !== true &&
        s.kind !== "cpu" &&
        isOnline(this.d.sockets(), s.seatId),
    );
  }

  async clearExpired(meta: RoomMeta, seats: SeatRecord[]): Promise<void> {
    const offer = await this.d.store.getRematch();
    if (!offer || offer.expiresAt > this.d.now()) return;
    this.requests.delete(offer.fromSeatId);
    await this.d.store.putRematch(null);
    await this.d.rearm();
    await this.broadcastOffer(meta, seats, "expired");
  }

  private display(offer: Awaited<ReturnType<RoomStore["getRematch"]>>) {
    if (!offer) return null;
    return {
      fromSeatId: offer.fromSeatId,
      fromName: offer.fromName,
      fromProfile: offer.fromProfile,
      accepted: [...offer.accepted],
      expiresAt: offer.expiresAt,
      ...(offer.to ? { to: offer.to } : {}),
    } satisfies RematchOffer;
  }

  async broadcastOffer(
    _meta: RoomMeta,
    seats: SeatRecord[],
    reason?: "started" | "declined" | "cancelled" | "expired",
    by?: string,
    to?: SwitchTo,
  ): Promise<void> {
    const now = this.d.now();
    let offer = await this.d.store.getRematch();
    if (offer && offer.expiresAt <= now) {
      this.requests.delete(offer.fromSeatId);
      await this.d.store.putRematch(null);
      await this.d.rearm();
      offer = undefined;
      reason = "expired";
    }
    const eligible = new Set(this.eligible(seats).map((s) => s.seatId));
    const payload = this.display(offer);
    for (const ws of this.d.sockets()) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      const seatId = seatIdOf(ws);
      if (seatId && eligible.has(seatId)) {
        send(ws, {
          type: "rematchOffer",
          offer: payload,
          ...(reason ? { reason } : {}),
          ...(by ? { by } : {}),
          ...(to ? { to } : {}),
        });
      }
    }
  }

  async request(
    _ws: WebSocket,
    seatId: string,
    meta: RoomMeta,
    seats: SeatRecord[],
    to?: SwitchTo,
  ): Promise<ErrorCode | null> {
    const me = seats.find((s) => s.seatId === seatId);
    if (!me || me.seatIndex === null || me.left === true || me.kind === "cpu") return "E_NOT_HOST";
    const raw = await this.d.store.getState();
    if (!raw) return "E_WRONG_PHASE";
    if (fromJSON(raw).phase !== "GAME_OVER") return "E_WRONG_PHASE";
    const now = this.d.now();
    const current = await this.d.store.getRematch();
    if (current && current.expiresAt > now) {
      // Your own offer again, or two different proposals at once: show the one that is up.
      if (current.fromSeatId === seatId || current.to?.game !== to?.game) {
        await this.broadcastOffer(meta, seats);
        return null;
      }
      return this.accept(_ws, seatId, meta, seats);
    }
    if (current) {
      this.requests.delete(current.fromSeatId);
      await this.d.store.putRematch(null);
    }
    const last = this.requests.get(seatId) ?? 0;
    if (now - last < REMATCH_RATE_MS) return "E_RATE_LIMITED";
    this.requests.set(seatId, now);
    await this.d.store.putRematch({
      fromSeatId: seatId,
      fromName: me.name,
      fromProfile: me.profile ?? { color: "slate", cat: "mad-cat" },
      accepted: [seatId],
      sentAt: now,
      expiresAt: now + REMATCH_OFFER_TTL_MS,
      ...(to ? { to } : {}),
    });
    await this.d.rearm();
    await this.broadcastOffer(meta, seats);
    await this.maybeStart(meta, seats);
    return null;
  }

  async accept(
    _ws: WebSocket,
    seatId: string,
    meta: RoomMeta,
    seats: SeatRecord[],
  ): Promise<ErrorCode | null> {
    const offer = await this.d.store.getRematch();
    if (!offer) return null;
    if (offer.expiresAt <= this.d.now()) {
      this.requests.delete(offer.fromSeatId);
      await this.d.store.putRematch(null);
      await this.broadcastOffer(meta, seats, "expired");
      return null;
    }
    if (!this.eligible(seats).some((s) => s.seatId === seatId) || offer.accepted.includes(seatId)) {
      await this.broadcastOffer(meta, seats);
      return null;
    }
    offer.accepted = [...offer.accepted, seatId];
    await this.d.store.putRematch(offer);
    await this.broadcastOffer(meta, seats);
    await this.maybeStart(meta, seats);
    return null;
  }

  async decline(
    _ws: WebSocket,
    seatId: string,
    meta: RoomMeta,
    seats: SeatRecord[],
  ): Promise<ErrorCode | null> {
    const offer = await this.d.store.getRematch();
    if (!offer) return null;
    const me = seats.find((s) => s.seatId === seatId);
    if (!me || !this.eligible(seats).some((s) => s.seatId === seatId)) return null;
    await this.d.store.putRematch(null);
    await this.d.rearm();
    const reason = offer.fromSeatId === seatId ? "cancelled" : "declined";
    this.requests.delete(offer.fromSeatId);
    await this.broadcastOffer(meta, seats, reason, me.name);
    return null;
  }

  private async maybeStart(meta: RoomMeta, seats: SeatRecord[]): Promise<void> {
    const offer = await this.d.store.getRematch();
    if (!offer) return;
    const eligible = this.eligible(seats);
    if (eligible.some((s) => !offer.accepted.includes(s.seatId))) return;
    this.requests.delete(offer.fromSeatId);
    await this.d.store.putRematch(null);
    await this.d.rearm();
    // Another game: this room stays finished and everyone moves on.
    if (offer.to) return this.broadcastOffer(meta, seats, "started", undefined, offer.to);
    // When people have left, computer players take their place so that the rest can go on.
    const table = seats.filter((s) => s.left !== true);
    while (table.length < MIN_PLAYERS) table.push(cpuSeat(table, this.d.now()));
    const started = await startLobbyGame(this.d.env(), this.d.storage, meta, table, this.d.now());
    if (!started.ok) return;
    await this.d.commit(meta, started.value.seats, started.value.state);
    await this.broadcastOffer(meta, started.value.seats, "started");
  }
}
