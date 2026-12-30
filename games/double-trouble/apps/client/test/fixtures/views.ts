import {
  advance,
  applyCommand,
  bustPercent,
  type CardKey,
  type Command,
  canAdvance,
  createGame,
  DEFAULT_RULES,
  type GameState,
  publicView,
  type Status,
  stackDeck,
  type Task,
} from "@dt/engine";
import type { ViewMessage } from "@dt/protocol";

export const CODE = "K7QF2";
export const NAMES = ["Andrew", "Cleo", "Dev", "Ria", "Sam", "Ana", "Ben", "Cy"];
export const seatIdOf = (i: number) => `seat${String(i).padStart(4, "0")}`;
const first = () => 0;

export interface Opts {
  version?: number;
  players?: number;
  you?: number;
  /** Cards in front of each player. */
  lines?: CardKey[][];
  status?: Status[];
  totals?: number[];
  turn?: number;
  brutal?: boolean;
  tasks?: Task[];
  /** Cards on top of the deck. */
  next?: CardKey[];
  /** A finished game with these winners and totals. */
  winners?: number[];
}

/** A real engine state in the middle of a round, on somebody's turn. */
export function makeState(o: Opts = {}): GameState {
  const n = o.players ?? 3;
  const s = createGame(n, {
    rng: first,
    dealer: n - 1,
    rules: { ...DEFAULT_RULES, brutal: o.brutal ?? false },
  });
  const lines = o.lines ?? [["n5", "n8"], ["n9"], ["n12", "n3"]];
  s.players.forEach((p, i) => {
    p.line = [...(lines[i] ?? (["n10"] as CardKey[]))];
    p.status = o.status?.[i] ?? "active";
    p.total = o.totals?.[i] ?? 0;
  });
  s.tasks = [{ t: "turn", next: o.turn ?? 0 }, ...(o.tasks ?? [])];
  s.turn = o.tasks ? (o.turn ?? 0) : null;
  if (o.winners) {
    s.phase = "GAME_OVER";
    s.winners = o.winners;
    s.history = [s.players.map((p) => p.total)];
    return s;
  }
  return run(o.next ? stackDeck(s, o.next) : s);
}

/** Lets cards come up until somebody has to decide. */
export function run(s: GameState): GameState {
  let cur = s;
  while (canAdvance(cur)) cur = advance(cur, first);
  return cur;
}

export function act(s: GameState, command: Command): GameState {
  const r = applyCommand(s, s.pending?.seat ?? 0, command, first);
  if (!r.ok) throw new Error(`refused: ${JSON.stringify(r)}`);
  return run(r.state);
}

export function viewOf(s: GameState, o: { version?: number; you?: number } = {}): ViewMessage {
  const you = o.you ?? 0;
  return {
    type: "view",
    version: o.version ?? 5,
    code: CODE,
    room: {
      name: "Friday cards",
      listed: true,
      maxPlayers: 8,
      brutal: s.rules.brutal,
      status: s.phase === "GAME_OVER" ? "finished" : "playing",
      joinLockedUntil: null,
    },
    seats: s.players.map((_, i) => ({
      seatId: seatIdOf(i),
      name: NAMES[i] as string,
      host: i === 0,
      kind: "human",
      online: true,
      away: false,
      left: false,
      record: { wins: 0, ties: 0, losses: 0 },
    })),
    game: {
      ...publicView(s),
      players: publicView(s).players.map((p, i) => ({ ...p, seatId: seatIdOf(i) })),
    },
    waiting: null,
    roundBreak: s.phase === "ROUND_END" ? { ready: [], ms: 20_000 } : null,
    you: { seatId: seatIdOf(you), host: you === 0, seat: you, bust: bustPercent(s, you) },
  };
}

export const makeGameView = (o: Opts = {}): ViewMessage => viewOf(makeState(o), o);
