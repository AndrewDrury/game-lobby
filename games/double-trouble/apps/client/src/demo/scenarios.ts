/** Situations worth looking at, as real engine states: everything after the start is the real game. */
import {
  type CardKey,
  cardDef,
  createGame,
  DEFAULT_RULES,
  type GameState,
  type Rng,
  type Rules,
  type Status,
  type Task,
} from "@dt/engine";

/** 5, "n13", "zero" … numbers are shorthand for plain number cards. */
type Short = number | CardKey;
const key = (c: Short): CardKey => (typeof c === "number" ? (`n${c}` as CardKey) : c);

interface Setup {
  /** Seat 0 is you. */
  lines?: Short[][];
  status?: Partial<Record<number, Status>>;
  totals?: number[];
  /** Cards that come next. */
  next?: Short[];
  turn?: number;
  rules?: Partial<Rules>;
  /** Work on top of the turn: a run of four, a card to resolve … */
  tasks?: Task[];
  /** Start with the deal instead of in the middle of a round. */
  deal?: boolean;
  players?: number;
}

export interface Scenario {
  id: string;
  group: string;
  name: string;
  /** What to look for. */
  look: string;
  setup: Setup;
  /** Not part of the engine: people and connections. */
  away?: boolean;
  left?: boolean;
  longNames?: boolean;
  offline?: boolean;
  rematchFrom?: number;
  /** The request is for another game of the site. */
  otherGame?: boolean;
}

export const DEFAULT_LINES: Short[][] = [
  [8, 3],
  [11, 5],
  [12, 9],
  [10, 6],
  [13, 4],
  [7, 12],
  [11, 9],
  [8, 10],
];

export function build(setup: Setup, players: number, brutal: boolean, rng: Rng): GameState {
  const n = setup.players ?? players;
  const rules = { ...DEFAULT_RULES, brutal, ...setup.rules };
  const next = (setup.next ?? []).map(key);
  if (setup.deal) return createGame(n, { rng, dealer: n - 1, rules, stack: next });
  const s = createGame(n, { rng, dealer: n - 1, rules });
  const take = (c: CardKey) => {
    const i = s.deck.indexOf(c);
    if (i >= 0) s.deck.splice(i, 1);
    return i >= 0;
  };
  const flight = (setup.tasks ?? []).flatMap((t): CardKey[] =>
    t.t === "resolve"
      ? [t.card]
      : t.t === "take"
        ? ["steal"]
        : t.t === "four"
          ? ["flipFour", ...t.aside]
          : t.t === "one"
            ? ["justOneMore"]
            : [],
  );
  flight.forEach(take);
  s.players.forEach((p, i) => {
    p.line = (setup.lines?.[i] ?? DEFAULT_LINES[i] ?? []).map(key).filter(take);
    p.status = setup.status?.[i] ?? "active";
    p.total = setup.totals?.[i] ?? 0;
  });
  s.deck.push(...next.filter(take).reverse());
  s.round = setup.totals ? 6 : 1;
  s.history = setup.totals
    ? fakeHistory(
        s.players.map((p) => p.total),
        s.round - 1,
      )
    : [];
  s.tasks = [{ t: "turn", next: setup.turn ?? 0 }, ...(setup.tasks ?? [])];
  s.turn = setup.tasks ? (setup.turn ?? 0) : null;
  return s;
}

/** Rounds that add up to these totals. */
function fakeHistory(totals: number[], rounds: number): number[][] {
  const part = totals.map((t) => Math.floor(t / rounds));
  return Array.from({ length: rounds }, (_, r) =>
    totals.map((t, i) => (r < rounds - 1 ? (part[i] ?? 0) : t - (part[i] ?? 0) * (rounds - 1))),
  );
}

const out = (...seats: number[]): Partial<Record<number, Status>> =>
  Object.fromEntries(seats.map((s) => [s, "busted" as const]));
const stayed = (...seats: number[]): Partial<Record<number, Status>> =>
  Object.fromEntries(seats.map((s) => [s, "stayed" as const]));

const near = [182, 175, 160, 140, 120, 100, 90, 80];

export const SCENARIOS: readonly Scenario[] = [
  {
    id: "new",
    group: "Whole game",
    name: "A new game",
    look: "Deal, turns, pace",
    setup: { deal: true },
  },
  {
    id: "deal-action",
    group: "Whole game",
    name: "Action card in the deal",
    look: "Somebody chooses before the first turn",
    setup: { deal: true, next: [5, "flipFour"] },
  },
  {
    id: "deal-mine",
    group: "Whole game",
    name: "You are dealt a Swap",
    look: "Choice with few cards on the table",
    setup: { deal: true, next: ["swap", 4, 9] },
  },

  {
    id: "turn",
    group: "Your turn",
    name: "Draw or stay",
    look: "Both buttons, points on Stay",
    setup: { next: [6] },
  },
  {
    id: "zero",
    group: "Your turn",
    name: "You hold the Zero",
    look: "Only Draw is offered",
    setup: { lines: [["zero", 5]], next: [9] },
  },
  {
    id: "empty",
    group: "Your turn",
    name: "You have no cards",
    look: "Only Draw is offered",
    setup: { lines: [[]], next: [12] },
  },
  {
    id: "bust",
    group: "Your turn",
    name: "Next card busts you",
    look: "Shake, marked pair, next player",
    setup: { lines: [[12, 8, 5]], next: [12] },
  },
  {
    id: "bonus",
    group: "Your turn",
    name: "One card from the bonus",
    look: "Seven cards end the round",
    setup: { lines: [[1, 2, 3, 4, 5, 6]], next: [9] },
  },
  {
    id: "wipe",
    group: "Your turn",
    name: "Wipeout 7",
    look: "Everything but the 7 leaves",
    setup: { lines: [[12, 8, 5, 10]], next: ["unlucky7"] },
  },
  {
    id: "twin",
    group: "Your turn",
    name: "Twin 13",
    look: "13 next to 13 does not bust",
    setup: { lines: [[13, 8]], next: ["lucky13", 13] },
  },
  {
    id: "many",
    group: "Your turn",
    name: "A crowded line",
    look: "Numbers and four minus cards fit",
    setup: { lines: [[12, 11, 10, 9, 8, "minus2", "minus4", "minus6", "half"]], next: [1] },
  },
  {
    id: "last",
    group: "Your turn",
    name: "Everybody else is done",
    look: "Turn stays with you",
    setup: { status: { ...out(1), ...stayed(2, 3, 4, 5, 6, 7) }, next: [6, 9] },
  },

  {
    id: "minus",
    group: "Your choices",
    name: "Give a minus card",
    look: "Effect on every option, you last",
    setup: { next: ["minus8"] },
  },
  {
    id: "half",
    group: "Your choices",
    name: "Give ½",
    look: "Halved points in the preview",
    setup: { next: ["half"] },
  },
  {
    id: "one",
    group: "Your choices",
    name: "Last Call",
    look: "Target draws once and stays",
    setup: { next: ["justOneMore", 11] },
  },
  {
    id: "four",
    group: "Your choices",
    name: "Four More",
    look: "Run of four with cards set aside",
    setup: { next: ["flipFour", 2, "minus4", 1, "steal"] },
  },
  {
    id: "steal",
    group: "Your choices",
    name: "Steal",
    look: "Who steals, then which card, bust warning",
    setup: { lines: [[8, 11]], next: ["steal"] },
  },
  {
    id: "swap",
    group: "Your choices",
    name: "Swap",
    look: "Two picks, preview for both",
    setup: { lines: [[8, 11, "minus4"]], next: ["swap"] },
  },
  {
    id: "discard",
    group: "Your choices",
    name: "Discard",
    look: "Effect under every card",
    setup: { lines: [[8, 11, "minus10"]], next: ["discard"] },
  },
  {
    id: "forced",
    group: "Your choices",
    name: "Only one option",
    look: "Resolves by itself, no question",
    setup: { status: out(1, 2, 3, 4, 5, 6, 7), next: ["minus6"] },
  },

  {
    id: "four-me",
    group: "Others act on you",
    name: "Four More on you",
    look: "Cards arrive one by one",
    setup: {
      turn: 1,
      tasks: [{ t: "four", seat: 0, left: 4, aside: [] }],
      next: [1, "minus2", 6, 9],
    },
  },
  {
    id: "four-bust",
    group: "Others act on you",
    name: "Four More busts you",
    look: "Stops at once",
    setup: { turn: 1, tasks: [{ t: "four", seat: 0, left: 4, aside: [] }], next: [1, "swap", 8] },
  },
  {
    id: "one-me",
    group: "Others act on you",
    name: "Last Call on you",
    look: "One card, then you stay",
    setup: { turn: 1, tasks: [{ t: "one", seat: 0, drawn: false }], next: [10] },
  },
  {
    id: "take-me",
    group: "Others act on you",
    name: "Somebody makes you steal",
    look: "You pick although it is not your turn",
    setup: { turn: 1, tasks: [{ t: "take", thief: 0, by: 1 }] },
  },
  {
    id: "cpu",
    group: "Others act on you",
    name: "Computer plays Swap",
    look: "Two cards change places",
    setup: { turn: 1, next: ["swap"] },
  },
  {
    id: "watch",
    group: "Others act on you",
    name: "You are out",
    look: "Watching the rest of the round",
    setup: { lines: [[8, 3, 8]], status: out(0), turn: 1 },
  },

  {
    id: "round",
    group: "End of a round",
    name: "Last player stays",
    look: "Pause, then the scores",
    setup: {
      status: { ...out(1), ...stayed(2, 3, 4, 5, 6, 7) },
      lines: [[8, 12, "half"]],
      totals: [44, 61, 80, 12, 33, 90, 5, 71],
    },
  },
  {
    id: "all-bust",
    group: "End of a round",
    name: "Everybody busts",
    look: "A round of zeros",
    setup: {
      status: out(1, 2, 3, 4, 5, 6, 7),
      lines: [
        [8, 12],
        [5, 11, 5],
        [9, 9],
        [10, 10],
      ],
      next: [12],
    },
  },
  {
    id: "reshuffle",
    group: "End of a round",
    name: "Extra round after a tie",
    look: "Nobody wins at 210 : 210",
    setup: {
      lines: [
        [10, 11],
        [11, 10],
      ],
      status: stayed(1, 2, 3, 4, 5, 6, 7),
      totals: [189, 189, 60, 40, 30, 20, 10, 5],
    },
  },

  {
    id: "win",
    group: "End of the game",
    name: "You win",
    look: "Reveal, fanfare, results",
    setup: { lines: [[12, 11, 5]], status: stayed(1, 2, 3, 4, 5, 6, 7), totals: near },
  },
  {
    id: "lose",
    group: "End of the game",
    name: "You lose",
    look: "Reveal, results",
    setup: {
      lines: [[3]],
      status: stayed(1, 2, 3, 4, 5, 6, 7),
      totals: [90, 190, 160, 140, 120, 100, 90, 80],
    },
  },
  {
    id: "tie",
    group: "End of the game",
    name: "Shared win",
    look: "Two winners (rule switch Q8)",
    setup: {
      rules: { tieAtTop: "sharedWin" },
      lines: [
        [10, 11],
        [11, 10],
      ],
      status: stayed(1, 2, 3, 4, 5, 6, 7),
      totals: [189, 189, 60, 40, 30, 20, 10, 5],
    },
  },
  {
    id: "offer",
    group: "End of the game",
    name: "Somebody wants a rematch",
    look: "Popup over the results",
    rematchFrom: 1,
    setup: {
      lines: [[3]],
      status: stayed(1, 2, 3, 4, 5, 6, 7),
      totals: [90, 190, 160, 140, 120, 100, 90, 80],
    },
  },
  {
    id: "switch",
    group: "End of the game",
    name: "Somebody wants to play another game",
    look: "Popup over the results",
    rematchFrom: 1,
    otherGame: true,
    setup: {
      lines: [[3]],
      status: stayed(1, 2, 3, 4, 5, 6, 7),
      totals: [90, 190, 160, 140, 120, 100, 90, 80],
    },
  },

  {
    id: "brutal-bonus",
    group: "Ruthless mode",
    name: "Bonus or attack",
    look: "Keep 15 or take 15",
    setup: { rules: { brutal: true }, lines: [[1, 2, 3, 4, 5, 6]], next: [9] },
  },
  {
    id: "brutal-minus",
    group: "Ruthless mode",
    name: "Minus for a busted player",
    look: "Players who are out are options",
    setup: {
      rules: { brutal: true },
      status: out(1),
      lines: [
        [8, 3],
        [11, 5, 11],
      ],
      next: ["minus10"],
    },
  },
  {
    id: "brutal-negative",
    group: "Ruthless mode",
    name: "Negative totals",
    look: "Minus signs everywhere",
    setup: {
      rules: { brutal: true },
      lines: [[2, "minus10"]],
      status: stayed(1, 2, 3, 4, 5, 6, 7),
      totals: [-23, 14, -5, 60, 0, 3, 8, -1],
    },
  },

  {
    id: "away",
    group: "People",
    name: "Somebody lost connection",
    look: "Countdown, tag",
    away: true,
    setup: { turn: 1 },
  },
  {
    id: "gone",
    group: "People",
    name: "Somebody left",
    look: "Seat stays, marked",
    left: true,
    setup: {},
  },
  {
    id: "offline",
    group: "People",
    name: "You lost connection",
    look: "Banner, dot",
    offline: true,
    setup: {},
  },
  {
    id: "names",
    group: "People",
    name: "Long names",
    look: "Nothing runs over",
    longNames: true,
    setup: { next: ["steal"] },
  },
  { id: "idle", group: "People", name: "You take too long", look: "Wait 12 seconds", setup: {} },
];

export const GROUPS = [...new Set(SCENARIOS.map((s) => s.group))];
export const isAction = (c: CardKey) => cardDef(c).kind === "action";
