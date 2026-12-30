import type { CardKey, Rules } from "./config";

export type Status = "active" | "stayed" | "busted";
export type Phase = "PLAYING" | "ROUND_END" | "GAME_OVER";
export type Rng = (n: number) => number;

export interface PlayerState {
  status: Status;
  line: CardKey[];
  /** Brutal mode: modifiers received after busting. */
  after: CardKey[];
  total: number;
  /** Left the game for good: out of play in every round, cannot win. */
  left: boolean;
}

export interface CardRef {
  seat: number;
  card: CardKey;
}

/** The one choice the game is waiting for. Everything in it is public. */
export type Decision =
  | { kind: "turn"; seat: number; canStay: boolean }
  | { kind: "target"; seat: number; card: CardKey; seats: number[] }
  | { kind: "take"; seat: number; card: "steal"; thief: number; cards: CardRef[] }
  | { kind: "discard"; seat: number; card: "discard"; cards: CardRef[] }
  | { kind: "swap"; seat: number; card: "swap"; cards: CardRef[] }
  | { kind: "bonus"; seat: number; seats: number[] };

export type Command =
  | { type: "hit" }
  | { type: "stay" }
  | { type: "target"; seat: number }
  | { type: "card"; seat: number; card: CardKey }
  | { type: "swap"; a: CardRef; b: CardRef }
  /** Brutal mode: null keeps the bonus, a seat takes the points away from that player. */
  | { type: "bonus"; seat: number | null };

/** Work still to do; the last entry is done first. */
export type Task =
  | { t: "deal"; k: number }
  | { t: "turn"; next: number }
  | { t: "resolve"; card: CardKey; seat: number }
  | { t: "take"; thief: number; by: number }
  | { t: "one"; seat: number; drawn: boolean }
  | { t: "four"; seat: number; left: number; aside: CardKey[] }
  | { t: "aside"; seat: number; cards: CardKey[] };

export type DrawVia = "deal" | "hit" | "one" | "four";

export type EventBody =
  | { type: "round"; round: number; dealer: number }
  | { type: "draw"; seat: number; card: CardKey; via: DrawVia }
  | { type: "stay"; seat: number; points: number; forced: boolean }
  | { type: "bust"; seat: number; card: CardKey }
  | { type: "wipe"; seat: number; count: number }
  | { type: "play"; seat: number; card: CardKey; target: number }
  | { type: "steal"; seat: number; from: number; card: CardKey }
  | { type: "discard"; seat: number; from: number; card: CardKey }
  | { type: "swap"; seat: number; a: CardRef; b: CardRef }
  | { type: "fizzle"; seat: number; card: CardKey }
  | { type: "reshuffle" }
  | { type: "bonus"; seat: number }
  | { type: "attack"; seat: number; target: number }
  | { type: "score"; round: number; scores: number[] }
  | { type: "win"; seats: number[] }
  | { type: "left"; seat: number };

/** `n` grows by one per event for the whole game. */
export type GameEvent = EventBody & { n: number };
export type GameEventType = EventBody["type"];

export interface ScoreParts {
  /** Sum of the Number cards. */
  numbers: number;
  half: boolean;
  /** Sum of the minus modifiers that count. */
  minus: number;
  zero: boolean;
  bonus: number;
  /** Points taken away by the bonus player (Brutal mode). */
  attack: number;
  score: number;
}

export interface RoundResult {
  bonusSeat: number | null;
  parts: ScoreParts[];
}

export interface GameState {
  v: 1;
  rules: Rules;
  phase: Phase;
  /** Grows with every change; a command must name the step it answers. */
  step: number;
  round: number;
  dealer: number;
  /** Seat whose turn it is; null during the deal. */
  turn: number | null;
  /** Next card last. Hidden: never leaves the server. */
  deck: CardKey[];
  discard: CardKey[];
  players: PlayerState[];
  tasks: Task[];
  pending: Decision | null;
  events: GameEvent[];
  eventCount: number;
  result: RoundResult | null;
  /** Round scores, one array per finished round. */
  history: number[][];
  winners: number[];
}

export const ERROR_CODES = ["E_WRONG_PHASE", "E_NOT_YOUR_TURN", "E_ILLEGAL_MOVE"] as const;
export type EngineErrorCode = (typeof ERROR_CODES)[number];
export type Result =
  | { ok: true; state: GameState }
  | { ok: false; error: { code: EngineErrorCode; reason?: string } };
