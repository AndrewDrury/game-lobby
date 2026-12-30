/** Every fixed number of the room and the protocol. Server and client both import these. */

/**
 * RULES.md Q1: the box says 3 or more. The engine also works with 2, so allowing two people only
 * takes a 2 here and in `MaxPlayersSchema`. The deck is enough for 18; 8 keeps the table readable
 * on a phone, and every player needs an own colour (there are 10).
 */
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;
export const DEFAULT_PLAYERS = 4;

export const ROOM_NAME_MIN = 3;
export const ROOM_NAME_MAX = 50;
export const PLAYER_NAME_MIN = 1;
export const PLAYER_NAME_MAX = 30;
export const PASSWORD_MIN = 4;
export const PASSWORD_MAX = 64;
/** Raw (pre-cleaning) cap on any name-like input, so cleaning does bounded work. */
export const NAME_RAW_MAX = 200;

export const CODE_LENGTH = 5;
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Session token: 32 random bytes, base64url (43 chars, no padding). */
export const TOKEN_BYTES = 32;
export const TOKEN_LENGTH = 43;
/** Invite key (K2.1): 32 random bytes, base64url (43 chars). A bearer secret: never listed or logged. */
export const INVITE_KEY_BYTES = 32;
export const INVITE_KEY_LENGTH = 43;
/** Random seat id, public within a room. */
export const SEAT_ID_LENGTH = 8;

export const LOCKOUT_FAILED_ATTEMPTS = 10;
export const LOCKOUT_MS = 15 * 60_000;

export const RATE_LIMITS = {
  create: { limit: 5, windowMs: 10 * 60_000 },
  /** Shared by join and reclaim. */
  join: { limit: 5, windowMs: 60_000 },
  list: { limit: 60, windowMs: 60_000 },
  wsConnect: { limit: 30, windowMs: 60_000 },
} as const;
export type RateLimitAction = keyof typeof RATE_LIMITS;

export const PUBLIC_LIST_MAX = 50;
export const PUBLIC_LIST_IDLE_MS = 30 * 60_000;

export const IDLE_ROOM_TTL_MS = 7 * 24 * 60 * 60_000;
export const FINISHED_ROOM_TTL_MS = 24 * 60 * 60_000;
/** K2.2: a room with no authenticated socket for this long is deleted. */
export const ABANDONED_ROOM_MS = 30 * 60_000;

/** The server decides for an absent player after this long. */
export const ABSENT_MS = 60_000;
/** … and for a connected player who does nothing, as long as other people are waiting. */
export const IDLE_MS = 120_000;
/** The countdown for such a player is shown for the last part of that time only. */
export const IDLE_WARN_MS = 60_000;
/** How long a computer player seems to think. */
export const CPU_PACE_MS = 1100;
/** Time between two cards that come up by themselves (a forced draw, a forced move). */
export const CARD_PACE_MS = 850;
export const DEAL_PACE_MS = 350;
/** The next round starts by itself after this long, or as soon as everybody is ready. */
export const ROUND_BREAK_MS = 20_000;

export const HEARTBEAT_MS = 25_000;

export const RECONNECT = {
  initialMs: 500,
  maxMs: 8_000,
  factor: 2,
  jitter: 0.2,
} as const;

export const PBKDF2_ITERATIONS = 100_000;
export const PBKDF2_SALT_BYTES = 16;

export const CLOSE = {
  NOT_AUTHED: 4001,
  KICKED: 4003,
  SESSION_ENDED: 4004,
  POLICY_VIOLATION: 4008,
} as const;
export type CloseCode = (typeof CLOSE)[keyof typeof CLOSE];

export const CHAT_TEXT_MAX = 500;
/** Raw (pre-cleaning) cap on chat text. */
export const CHAT_RAW_MAX = 1000;
export const CHAT_HISTORY_MAX = 30;
/** Per-seat fixed-window limits (in memory on the room). */
export const CHAT_RATE = {
  text: { limit: 5, windowMs: 10_000 },
  react: { limit: 10, windowMs: 10_000 },
} as const;

/** T-NEW-30: a rematch offer is dropped after 10 minutes. */
export const REMATCH_OFFER_TTL_MS = 10 * 60 * 1000;
/** T-NEW-30: one rematch request per seat per 5 seconds. */
export const REMATCH_RATE_MS = 5000;
