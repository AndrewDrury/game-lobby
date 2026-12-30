/** One playable table for the demo: the engine runs here instead of on the server. */
import {
  advance,
  applyCommand,
  bustPercent,
  type CardKey,
  canAdvance,
  cpuCommand,
  type GameState,
  publicView,
  stackDeck,
  startNextRound,
} from "@dt/engine";
import {
  CARD_PACE_MS,
  type ClientMessage,
  CPU_PACE_MS,
  DEAL_PACE_MS,
  PROFILE_CATS,
  PROFILE_COLORS,
  type Profile,
  type RematchOffer,
  ROUND_BREAK_MS,
  type ViewMessage,
} from "@dt/protocol";
import { useEffect, useReducer, useRef } from "preact/hooks";
import { DEMO_CODE } from "../game/model";
import { Board } from "../screens/Game";
import { otherGames } from "../switchGame";
import { build, type Scenario } from "./scenarios";

export interface TableOptions {
  players: number;
  brutal: boolean;
  /** 1 is the speed of the real server. */
  speed: number;
  /** "me": you against computers; "all": you play every seat; "none": the computers play for you. */
  control: "me" | "all" | "none";
}

const NAMES = ["Andrew", "Mochi", "Pixel", "Biscuit", "Nova", "Ziggy", "Olive", "Tofu"];
const LONG = [
  "Maximiliana von Hohenstein-Berg",
  "WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
  "Konstantinopolitanerin Greta",
];
const rng = (n: number) => Math.floor(Math.random() * n);
const seatId = (i: number) => `demo000${i}`;

/** The table for scripts and for the panel around it: `window.demo`. */
export interface DemoHandle {
  state: () => GameState;
  view: () => ViewMessage;
  next: (cards: CardKey[]) => void;
  pause: (on: boolean) => void;
}
declare global {
  interface Window {
    demo?: DemoHandle;
  }
}

export function DemoTable({
  scenario: sc,
  options: o,
}: {
  scenario: Scenario;
  options: TableOptions;
}) {
  const game = useRef<GameState | null>(null);
  game.current ??= build(sc.setup, o.players, o.brutal, rng);
  const version = useRef(1);
  const paused = useRef(false);
  const breakEnds = useRef<number | null>(null);
  const games = useRef(1);
  const offer = useRef<RematchOffer | null>(null);
  const resyncNext = useRef(true);
  /** Your own name and avatar, once changed. */
  const me = useRef<{ name?: string | undefined; profile?: Profile }>({});
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const s = game.current;
  const you = o.control === "all" ? (s.pending?.seat ?? 0) : 0;

  const set = (next: GameState) => {
    if (next.phase === "ROUND_END" && game.current?.phase !== "ROUND_END")
      breakEnds.current = Date.now() + ROUND_BREAK_MS;
    game.current = next;
    version.current += 1;
    if (next.phase === "GAME_OVER" && sc.rematchFrom !== undefined) {
      offer.current = {
        fromSeatId: seatId(sc.rematchFrom),
        fromName: NAMES[sc.rematchFrom] ?? "",
        fromProfile: { color: "teal", cat: "mad-cat" },
        accepted: [seatId(sc.rematchFrom)],
        expiresAt: Date.now() + 600_000,
        ...(sc.otherGame
          ? {
              to: {
                game: otherGames()[0]?.id ?? "color-dice",
                code: DEMO_CODE,
                invite: "a".repeat(43),
              },
            }
          : {}),
      };
    }
    redraw(0);
  };

  const played = games.current - (s.phase === "GAME_OVER" ? 0 : 1);
  const view: ViewMessage = {
    type: "view",
    version: version.current,
    code: DEMO_CODE,
    room: {
      name: "Demo table",
      listed: false,
      maxPlayers: 8,
      brutal: s.rules.brutal,
      status: s.phase === "GAME_OVER" ? "finished" : "playing",
      joinLockedUntil: null,
    },
    seats: s.players.map((_, i) => ({
      seatId: seatId(i),
      name: (i === 0 && me.current.name) || (sc.longNames && LONG[i]) || (NAMES[i] ?? ""),
      host: i === 0,
      kind: i === 0 || o.control === "all" || (i === 1 && (sc.away || sc.left)) ? "human" : "cpu",
      online: !(i === 1 && (sc.away || sc.left)),
      away: i === 1 && !!sc.away,
      left: i === 1 && !!sc.left,
      record: {
        wins: s.winners.includes(i) ? played : 0,
        ties: 0,
        losses: s.winners.includes(i) ? 0 : played,
      },
      profile: (i === 0 && me.current.profile) || {
        color: PROFILE_COLORS[(i * 3) % PROFILE_COLORS.length] ?? "slate",
        cat: PROFILE_CATS[i % PROFILE_CATS.length] ?? "mad-cat",
      },
    })),
    game: {
      ...publicView(s),
      players: publicView(s).players.map((p, i) => ({
        ...p,
        seatId: seatId(i),
        left: p.left || (i === 1 && !!sc.left),
      })),
    },
    waiting:
      sc.away && s.pending?.seat === 1 ? { seatId: seatId(1), ms: 60_000, idle: false } : null,
    roundBreak:
      s.phase === "ROUND_END"
        ? { ready: [], ms: Math.max(0, (breakEnds.current ?? Date.now()) - Date.now()) }
        : null,
    you: { seatId: seatId(you), host: true, seat: you, bust: bustPercent(s, you) },
  };

  // The clock of the table: cards by themselves, computer moves, the next round.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const g = game.current;
      if (!g || paused.current) return;
      const seat = g.pending?.seat;
      const mine =
        o.control === "all" || (o.control === "me" && seat === 0) || (sc.away && seat === 1);
      if (canAdvance(g)) set(advance(g, rng));
      else if (g.phase === "ROUND_END") set(startNextRound(g));
      else if (g.pending && seat !== undefined && !mine) {
        const r = applyCommand(g, seat, cpuCommand(g, seat, Math.random), rng);
        if (r.ok) set(r.state);
      }
    };
    const pace = canAdvance(s)
      ? s.tasks[0]?.t === "deal"
        ? DEAL_PACE_MS
        : CARD_PACE_MS
      : s.phase === "ROUND_END"
        ? ROUND_BREAK_MS
        : CPU_PACE_MS;
    timer = setTimeout(
      tick,
      s.phase === "ROUND_END" && o.control !== "none" ? pace : pace / o.speed,
    );
    window.demo = {
      state: () => game.current as GameState,
      view: () => view,
      next: (cards) => set(stackDeck(game.current as GameState, cards)),
      pause: (on) => {
        paused.current = on;
        if (!on) redraw(0);
        else clearTimeout(timer);
      },
    };
    return () => clearTimeout(timer);
  });

  const send = (m: ClientMessage): boolean => {
    const g = game.current;
    if (!g) return false;
    if (m.type === "play" && g.pending && m.step === g.step) {
      const r = applyCommand(g, g.pending.seat, m.command, rng);
      if (r.ok) set(r.state);
    } else if (m.type === "ready" && g.phase === "ROUND_END") set(startNextRound(g));
    else if (m.type === "rematchRequest" || m.type === "rematchAccept") {
      games.current += 1;
      offer.current = null;
      set(build({ deal: true }, g.players.length, g.rules.brutal, rng));
    } else if (m.type === "rematchDecline") {
      offer.current = null;
      redraw(0);
    } else if (m.type === "profile") {
      me.current = { ...me.current, ...m };
      redraw(0);
    }
    return true;
  };

  return (
    <Board
      key={games.current}
      view={view}
      status={sc.offline ? "reconnecting" : "online"}
      toast={null}
      conn={{ send, resyncNext }}
      refused={0}
      rematch={offer.current}
    />
  );
}
