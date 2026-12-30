import { CARD_KEYS, type Command } from "@dt/engine";
import { z } from "zod";
import { REACTIONS } from "./chat";
import { PlayerNameSchema, SwitchToSchema, TokenSchema } from "./common";
import { CHAT_RAW_MAX, MAX_PLAYERS } from "./limits";
import { ProfileSchema } from "./profile";

export const AuthMsgSchema = z.object({ type: z.literal("auth"), token: TokenSchema }).strict();

const SeatSchema = z
  .number()
  .int()
  .min(0)
  .max(MAX_PLAYERS - 1);
export const CardKeySchema = z.enum(CARD_KEYS);
export const CardRefSchema = z.object({ seat: SeatSchema, card: CardKeySchema }).strict();

export const CommandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hit") }).strict(),
  z.object({ type: z.literal("stay") }).strict(),
  z.object({ type: z.literal("target"), seat: SeatSchema }).strict(),
  z.object({ type: z.literal("card"), seat: SeatSchema, card: CardKeySchema }).strict(),
  z.object({ type: z.literal("swap"), a: CardRefSchema, b: CardRefSchema }).strict(),
  z.object({ type: z.literal("bonus"), seat: SeatSchema.nullable() }).strict(),
]) satisfies z.ZodType<Command>;

/** A move. `step` must be the game's current step, so a late or double tap never acts twice. */
export const PlayMsgSchema = z
  .object({ type: z.literal("play"), step: z.number().int().min(1), command: CommandSchema })
  .strict();
/** "Continue" on the round table. */
export const ReadyMsgSchema = z.object({ type: z.literal("ready") }).strict();

/** Host only (legacy): same as `rematchRequest`; the other seats still have to accept. */
export const RematchMsgSchema = z.object({ type: z.literal("rematch") }).strict();
/** T-NEW-30: any non-left seat asks for a rematch once the game is over (the sender accepts). */
/** `to`: the table should go on with another game of the site. */
export const RematchRequestMsgSchema = z
  .object({ type: z.literal("rematchRequest"), to: SwitchToSchema.optional() })
  .strict();
/** Accept the pending offer; the game restarts when every non-left seat has accepted. */
export const RematchAcceptMsgSchema = z.object({ type: z.literal("rematchAccept") }).strict();
/** Decline the pending offer (the requester's own decline is a cancel). Clears it for everyone. */
export const RematchDeclineMsgSchema = z.object({ type: z.literal("rematchDecline") }).strict();

export const PingMsgSchema = z.object({ type: z.literal("ping") }).strict();

/** Raw text is capped here; the server cleans it and enforces CHAT_TEXT_MAX. */
export const ChatMsgSchema = z
  .object({ type: z.literal("chat"), text: z.string().max(CHAT_RAW_MAX) })
  .strict();

export const ReactMsgSchema = z
  .object({ type: z.literal("react"), emoji: z.enum(REACTIONS) })
  .strict();

/** Between games (lobby or finished): change the seat's colour and cat, and optionally its name. */
export const ProfileMsgSchema = z
  .object({ type: z.literal("profile"), profile: ProfileSchema, name: PlayerNameSchema.optional() })
  .strict();

/** Every game-socket message a client may send. */
export const ClientMessageSchema = z.discriminatedUnion("type", [
  AuthMsgSchema,
  PlayMsgSchema,
  ReadyMsgSchema,
  RematchMsgSchema,
  RematchRequestMsgSchema,
  RematchAcceptMsgSchema,
  RematchDeclineMsgSchema,
  PingMsgSchema,
  ChatMsgSchema,
  ReactMsgSchema,
  ProfileMsgSchema,
]);
export type ClientMessage = z.infer<typeof ClientMessageSchema>;
export type ClientMessageType = ClientMessage["type"];
export type AuthMsg = z.infer<typeof AuthMsgSchema>;

/** Upper bound on a raw client frame (a CHAT_RAW_MAX chat with JSON escapes fits); anything larger is rejected before JSON.parse. */
export const MAX_CLIENT_MESSAGE_CHARS = 2048;

/**
 * Parse one raw WebSocket frame. Returns `null` for anything that is not a valid
 * client message (too long, not JSON, wrong shape, extra fields).
 */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (typeof raw !== "string" || raw.length > MAX_CLIENT_MESSAGE_CHARS) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  const result = ClientMessageSchema.safeParse(data);
  return result.success ? result.data : null;
}
