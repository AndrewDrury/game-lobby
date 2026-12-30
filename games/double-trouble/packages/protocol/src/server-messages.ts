import type { GameEventType, PublicPlayer, PublicGame as TableView } from "@dt/engine";
import { z } from "zod";
import type { ChatEntry } from "./chat";
import { CardKeySchema, CardRefSchema, type ClientMessageType } from "./client-messages";
import {
  GameCodeSchema,
  type MaxPlayers,
  MaxPlayersSchema,
  type RoomStatus,
  RoomStatusSchema,
  SeatIdSchema,
  type SwitchTo,
  SwitchToSchema,
} from "./common";
import { type ErrorCode, ErrorCodeSchema } from "./errors";
import { type PublicGame, PublicGameSchema } from "./http";
import { MAX_PLAYERS, PLAYER_NAME_MAX, PUBLIC_LIST_MAX, ROOM_NAME_MAX } from "./limits";
import { type Profile, ProfileSchema } from "./profile";

/* ---------- The per-player view (C7) ---------- */

export interface ViewRoom {
  name: string;
  listed: boolean;
  maxPlayers: MaxPlayers;
  /** The harsher rules variant. */
  brutal: boolean;
  status: RoomStatus;
  /** Epoch ms; only meaningful to the host (lockout warning). */
  joinLockedUntil: number | null;
}

export interface ViewSeat {
  seatId: string;
  name: string;
  host: boolean;
  kind: "human" | "cpu";
  online: boolean;
  away: boolean;
  /** The seat left the game for good (K2.2). */
  left: boolean;
  /** Wins/ties/losses in this room across rematches. Public. */
  record: { wins: number; ties: number; losses: number };
  /** Public cosmetic profile (T-NEW-13); absent only from an older server. */
  profile?: Profile;
}

/** Everything the table can see (from the engine), with each player's seat id. */
export type ViewPlayer = PublicPlayer & { seatId: string };
export type ViewGame = Omit<TableView, "players"> & { players: ViewPlayer[] };

export interface ViewYou {
  seatId: string;
  host: boolean;
  /** Seat index once the game started; null in the lobby. */
  seat: number | null;
  /** Chance in percent that your next card busts you, from cards everybody has seen. */
  bust: number;
}

export interface ViewMessage {
  type: "view";
  version: number;
  code: string;
  room: ViewRoom;
  seats: ViewSeat[];
  game: ViewGame | null;
  /**
   * The person everybody is waiting for; the server decides for them in `ms`. `idle`: they are
   * connected but do nothing, while other people wait.
   */
  waiting: { seatId: string; ms: number; idle: boolean } | null;
  /** Between rounds: who tapped Continue, and when the next round starts anyway. */
  roundBreak: { ready: string[]; ms: number } | null;
  you: ViewYou;
}

/* ---------- Other server → client messages ---------- */

export interface ErrorMessage {
  type: "error";
  code: ErrorCode;
  reason?: string;
  /** The client message type that failed; null when the frame could not be parsed. */
  command: ClientMessageType | null;
}
export interface KickedMessage {
  type: "kicked";
}
export interface SessionEndedMessage {
  type: "sessionEnded";
}
export interface PongMessage {
  type: "pong";
}

/** Sent to every authenticated socket in the room, including the sender. */
export type ChatMessage = { type: "chat" } & ChatEntry;
/** Sent once after `auth`, right after the first `view`: last text messages only. */
export interface ChatHistoryMessage {
  type: "chatHistory";
  messages: ChatEntry[];
}

/** A pending rematch request (T-NEW-30). Display data only: no tokens, no hidden state. */
export interface RematchOffer {
  fromSeatId: string;
  fromName: string;
  fromProfile: Profile;
  /** Seats that said yes (the requester included). */
  accepted: string[];
  /** Epoch ms; the offer is dropped 10 minutes after it was sent. */
  expiresAt: number;
  /** Set when the rematch is a different game. */
  to?: SwitchTo | undefined;
}
/** Why an offer went away (absent while it is pending). */
export type RematchEnd = "started" | "declined" | "cancelled" | "expired";
/** Sent to the room's game sockets and watch sockets of non-left seats: the offer now, or null. */
export interface RematchOfferMessage {
  type: "rematchOffer";
  offer: RematchOffer | null;
  reason?: RematchEnd;
  /** Display name of the seat that declined. */
  by?: string;
  /** With `started`: everyone accepted, continue in this room of another game. */
  to?: SwitchTo | undefined;
}

export type ServerMessage =
  | RematchOfferMessage
  | ViewMessage
  | ErrorMessage
  | KickedMessage
  | SessionEndedMessage
  | PongMessage
  | ChatMessage
  | ChatHistoryMessage;

/** Lobby socket: the only message it ever sends. */
export interface LobbyMessage {
  type: "games";
  games: PublicGame[];
}

/* ---------- Schema for `view` (for client tests validating fixtures) ---------- */

const NonNegInt = z.number().int().min(0);
const Int = z.number().int();
const Seat = NonNegInt.max(MAX_PLAYERS - 1);
const Seats = z.array(Seat).max(MAX_PLAYERS);
const Cards = z.array(CardKeySchema);
const Refs = z.array(CardRefSchema);

const DecisionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("turn"), seat: Seat, canStay: z.boolean() }).strict(),
  z.object({ kind: z.literal("target"), seat: Seat, card: CardKeySchema, seats: Seats }).strict(),
  z
    .object({
      kind: z.literal("take"),
      seat: Seat,
      card: z.literal("steal"),
      thief: Seat,
      cards: Refs,
    })
    .strict(),
  z
    .object({ kind: z.literal("discard"), seat: Seat, card: z.literal("discard"), cards: Refs })
    .strict(),
  z.object({ kind: z.literal("swap"), seat: Seat, card: z.literal("swap"), cards: Refs }).strict(),
  z.object({ kind: z.literal("bonus"), seat: Seat, seats: Seats }).strict(),
]);

const EVENT_TYPES = [
  "round",
  "draw",
  "stay",
  "bust",
  "wipe",
  "play",
  "steal",
  "discard",
  "swap",
  "fizzle",
  "reshuffle",
  "bonus",
  "attack",
  "score",
  "win",
  "left",
] as const satisfies readonly GameEventType[];

const ViewGameSchema = z
  .object({
    phase: z.enum(["PLAYING", "ROUND_END", "GAME_OVER"]),
    brutal: z.boolean(),
    step: Int,
    round: Int,
    dealer: Seat,
    dealing: z.boolean(),
    turn: Seat.nullable(),
    deckCount: NonNegInt,
    discardCount: NonNegInt,
    players: z
      .array(
        z
          .object({
            seatId: SeatIdSchema,
            status: z.enum(["active", "stayed", "busted"]),
            line: Cards,
            after: Cards,
            total: Int,
            left: z.boolean(),
            points: Int,
          })
          .strict(),
      )
      .max(MAX_PLAYERS),
    pending: DecisionSchema.nullable(),
    card: CardKeySchema.nullable(),
    running: z.array(
      z
        .object({ kind: z.enum(["one", "four"]), seat: Seat, left: NonNegInt, aside: Cards })
        .strict(),
    ),
    // Event payloads are engine-defined; only the discriminator is checked here.
    events: z.array(z.looseObject({ type: z.enum(EVENT_TYPES), n: NonNegInt })).max(100),
    result: z
      .object({
        bonusSeat: Seat.nullable(),
        parts: z.array(
          z
            .object({
              numbers: Int,
              half: z.boolean(),
              minus: Int,
              zero: z.boolean(),
              bonus: Int,
              attack: Int,
              score: Int,
            })
            .strict(),
        ),
      })
      .strict()
      .nullable(),
    history: z.array(z.array(Int)),
    winners: Seats,
  })
  .strict();

export const ViewMessageSchema = z
  .object({
    type: z.literal("view"),
    version: NonNegInt,
    code: GameCodeSchema,
    room: z
      .object({
        name: z.string().max(ROOM_NAME_MAX),
        listed: z.boolean(),
        maxPlayers: MaxPlayersSchema,
        brutal: z.boolean(),
        status: RoomStatusSchema,
        joinLockedUntil: NonNegInt.nullable(),
      })
      .strict(),
    seats: z
      .array(
        z
          .object({
            seatId: SeatIdSchema,
            name: z.string().max(PLAYER_NAME_MAX),
            host: z.boolean(),
            kind: z.enum(["human", "cpu"]),
            online: z.boolean(),
            away: z.boolean(),
            left: z.boolean(),
            record: z.object({ wins: NonNegInt, ties: NonNegInt, losses: NonNegInt }).strict(),
            profile: ProfileSchema.optional(),
          })
          .strict(),
      )
      .max(MAX_PLAYERS),
    game: ViewGameSchema.nullable(),
    waiting: z
      .object({ seatId: SeatIdSchema, ms: NonNegInt, idle: z.boolean() })
      .strict()
      .nullable(),
    roundBreak: z
      .object({ ready: z.array(SeatIdSchema).max(MAX_PLAYERS), ms: NonNegInt })
      .strict()
      .nullable(),
    you: z
      .object({
        seatId: SeatIdSchema,
        host: z.boolean(),
        seat: Seat.nullable(),
        bust: NonNegInt.max(100),
      })
      .strict(),
  })
  .strict();

export const ErrorMessageSchema = z
  .object({
    type: z.literal("error"),
    code: ErrorCodeSchema,
    reason: z.string().max(200).optional(),
    command: z
      .enum([
        "auth",
        "play",
        "ready",
        "rematch",
        "rematchRequest",
        "rematchAccept",
        "rematchDecline",
        "ping",
        "chat",
        "react",
        "profile",
      ] as const satisfies readonly ClientMessageType[])
      .nullable(),
  })
  .strict();

export const RematchOfferSchema = z
  .object({
    fromSeatId: SeatIdSchema,
    fromName: z.string().min(1).max(PLAYER_NAME_MAX),
    fromProfile: ProfileSchema,
    accepted: z.array(SeatIdSchema).max(MAX_PLAYERS),
    expiresAt: z.number().int().min(0),
    to: SwitchToSchema.optional(),
  })
  .strict();
export const RematchOfferMessageSchema = z
  .object({
    type: z.literal("rematchOffer"),
    offer: RematchOfferSchema.nullable(),
    reason: z.enum(["started", "declined", "cancelled", "expired"]).optional(),
    by: z.string().min(1).max(PLAYER_NAME_MAX).optional(),
    to: SwitchToSchema.optional(),
  })
  .strict();

export const KickedMessageSchema = z.object({ type: z.literal("kicked") }).strict();
export const SessionEndedMessageSchema = z.object({ type: z.literal("sessionEnded") }).strict();
export const PongMessageSchema = z.object({ type: z.literal("pong") }).strict();
export const LobbyMessageSchema = z
  .object({ type: z.literal("games"), games: z.array(PublicGameSchema).max(PUBLIC_LIST_MAX) })
  .strict();
