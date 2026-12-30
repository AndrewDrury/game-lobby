/**
 * The game as an explicit to-do list (RULES.md section 9): `tasks` is a stack, the last entry is
 * done first, so a card revealed by another card is finished before the outer one goes on.
 * At most one card is shown per step; between steps the caller may pause, which gives the table
 * time to see each card. Public functions never change the state they are given.
 */
import {
  BONUS_POINTS,
  CARD_KEYS,
  type CardKey,
  cardDef,
  DEFAULT_RULES,
  ENGINE_MAX_PLAYERS,
  ENGINE_MIN_PLAYERS,
  FOUR_FLIPS,
  type Rules,
  TARGET_SCORE,
} from "./config";
import { cpuCommand } from "./cpu";
import { hasBonus, isLegalLine, isNumber, lineScore, scoreParts } from "./score";
import type {
  CardRef,
  Command,
  Decision,
  DrawVia,
  EngineErrorCode,
  EventBody,
  GameState,
  PlayerState,
  Result,
  Rng,
  Task,
} from "./types";

const MAX_EVENTS = 80;

/* ---------- small helpers ---------- */

const player = (s: GameState, seat: number): PlayerState => {
  const p = s.players[seat];
  if (!p) throw new Error(`no seat ${seat}`);
  return p;
};
const seatsOf = (s: GameState): number[] => s.players.map((_, i) => i);
const inPlay = (s: GameState, seat: number): boolean => player(s, seat).status !== "busted";
const seatsInPlay = (s: GameState): number[] => seatsOf(s).filter((i) => inPlay(s, i));
const same = (a: CardRef, b: CardRef): boolean => a.seat === b.seat && a.card === b.card;

function cardsOf(s: GameState, seats: number[]): CardRef[] {
  return seats.flatMap((seat) => player(s, seat).line.map((card) => ({ seat, card })));
}

function emit(s: GameState, e: EventBody): void {
  s.events.push({ ...e, n: s.eventCount });
  s.eventCount += 1;
  if (s.events.length > MAX_EVENTS) s.events.splice(0, s.events.length - MAX_EVENTS);
}

function shuffle(cards: CardKey[], rng: Rng): void {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    const a = cards[i] as CardKey;
    cards[i] = cards[j] as CardKey;
    cards[j] = a;
  }
}

export function fullDeck(): CardKey[] {
  return CARD_KEYS.flatMap((c) => Array.from({ length: cardDef(c).count }, () => c));
}

/** Puts `cards` on top of the deck, first one next. Cards the deck does not hold are ignored. */
export function stackDeck(state: GameState, cards: readonly CardKey[]): GameState {
  const s = structuredClone(state);
  const top: CardKey[] = [];
  for (const c of cards) {
    const i = s.deck.indexOf(c);
    if (i < 0) continue;
    s.deck.splice(i, 1);
    top.push(c);
  }
  s.deck.push(...top.reverse());
  return s;
}

/** K2, K3: only the discard pile is shuffled in, and only when a card is needed. */
function draw(s: GameState, rng: Rng): CardKey | null {
  if (s.deck.length === 0) {
    if (s.discard.length === 0) return null;
    s.deck = s.discard;
    s.discard = [];
    shuffle(s.deck, rng);
    emit(s, { type: "reshuffle" });
  }
  return s.deck.pop() ?? null;
}

/* ---------- cards entering and leaving lines ---------- */

/** Arrival steps 2 to 4 (section 6); the card is already in the line. */
function settleArrival(s: GameState, seat: number, card: CardKey): void {
  const p = player(s, seat);
  if (card === "unlucky7") {
    const gone = p.line.filter((c) => c !== "unlucky7");
    s.discard.push(...gone);
    p.line = ["unlucky7"];
    if (gone.length > 0) emit(s, { type: "wipe", seat, count: gone.length });
    if (s.rules.unlucky7WipesSetAsideCards) {
      const four = [...s.tasks].reverse().find((t) => t.t === "four" && t.seat === seat);
      if (four?.t === "four") {
        s.discard.push(...four.aside);
        four.aside = [];
      }
    }
  }
  if (!isLegalLine(p.line)) {
    p.status = "busted";
    emit(s, { type: "bust", seat, card });
  }
}

function arrive(s: GameState, arrivals: CardRef[]): void {
  for (const a of arrivals) player(s, a.seat).line.push(a.card);
  for (const a of arrivals) settleArrival(s, a.seat, a.card);
  for (const a of arrivals) {
    const p = player(s, a.seat);
    if (p.status !== "busted" && hasBonus(p.line, s.rules)) {
      endRound(s, a.seat);
      return;
    }
  }
}

function removeCard(s: GameState, ref: CardRef): void {
  const line = player(s, ref.seat).line;
  line.splice(line.indexOf(ref.card), 1);
}

/** A card comes off the deck for `seat`. Number cards arrive, the others wait to be resolved. */
function reveal(s: GameState, seat: number, card: CardKey, via: DrawVia): void {
  emit(s, { type: "draw", seat, card, via });
  if (isNumber(card)) arrive(s, [{ seat, card }]);
  else s.tasks.push({ t: "resolve", card, seat });
}

/* ---------- playing cards ---------- */

function targetsFor(s: GameState, card: CardKey): number[] {
  if (cardDef(card).kind === "modifier" && s.rules.brutal) {
    return seatsOf(s).filter((i) => !player(s, i).left); // B2
  }
  const seats = seatsInPlay(s);
  if (card !== "steal") return seats;
  // X2: a thief needs somebody else's card to take.
  return seats.filter((i) => seats.some((o) => o !== i && player(s, o).line.length > 0));
}

/** Performs a card whose target is known. The resolve task is already off the stack. */
function playOn(s: GameState, by: number, card: CardKey, target: number): void {
  emit(s, { type: "play", seat: by, card, target });
  if (card === "justOneMore") s.tasks.push({ t: "one", seat: target, drawn: false });
  else if (card === "flipFour")
    s.tasks.push({ t: "four", seat: target, left: FOUR_FLIPS, aside: [] });
  else if (card === "steal") s.tasks.push({ t: "take", thief: target, by });
  else {
    const p = player(s, target);
    (p.status === "busted" ? p.after : p.line).push(card);
  }
}

function take(s: GameState, thief: number, ref: CardRef): void {
  removeCard(s, ref);
  s.discard.push("steal");
  emit(s, { type: "steal", seat: thief, from: ref.seat, card: ref.card });
  arrive(s, [{ seat: thief, card: ref.card }]);
}

function discardCard(s: GameState, by: number, ref: CardRef): void {
  removeCard(s, ref);
  s.discard.push(ref.card, "discard");
  emit(s, { type: "discard", seat: by, from: ref.seat, card: ref.card });
}

/** W4: both cards leave first, then both arrive. */
function swapCards(s: GameState, by: number, a: CardRef, b: CardRef): void {
  removeCard(s, a);
  removeCard(s, b);
  s.discard.push("swap");
  emit(s, { type: "swap", seat: by, a, b });
  arrive(s, [
    { seat: a.seat, card: b.card },
    { seat: b.seat, card: a.card },
  ]);
}

/* ---------- the task runner ---------- */

type Outcome = "silent" | "shown" | "wait";

/** What a resolve or take task leads to: a choice, a forced move, or nothing to do. */
function choiceFor(
  s: GameState,
  task: Extract<Task, { t: "resolve" | "take" }>,
): { ask: Decision } | { forced: () => void } | { fizzle: CardKey; seat: number } {
  if (task.t === "take") {
    const seats = seatsInPlay(s).filter((i) => i !== task.thief);
    const cards = inPlay(s, task.thief) ? cardsOf(s, seats) : [];
    const [only] = cards;
    if (!only) return { fizzle: "steal", seat: task.thief };
    if (cards.length === 1) return { forced: () => take(s, task.thief, only) };
    const seat = s.rules.stealCardChosenBy === "thief" ? task.thief : task.by;
    return { ask: { kind: "take", seat, card: "steal", thief: task.thief, cards } };
  }
  const { card, seat } = task;
  if (card === "discard" || card === "swap") {
    const cards = cardsOf(s, seatsInPlay(s));
    const [a, b] = cards;
    if (card === "discard") {
      if (!a) return { fizzle: card, seat };
      if (cards.length === 1) return { forced: () => discardCard(s, seat, a) };
      return { ask: { kind: "discard", seat, card, cards } };
    }
    if (!a || !cards.some((c) => c.seat !== a.seat)) return { fizzle: card, seat };
    if (cards.length === 2 && b) return { forced: () => swapCards(s, seat, a, b) };
    return { ask: { kind: "swap", seat, card, cards } };
  }
  const seats = targetsFor(s, card);
  const [only] = seats;
  if (only === undefined) return { fizzle: card, seat };
  if (seats.length === 1) return { forced: () => playOn(s, seat, card, only) };
  return { ask: { kind: "target", seat, card, seats } };
}

/** Does the next piece of work. With `mayShow` false it stops before anything the table must see. */
function runTask(s: GameState, rng: Rng, mayShow: boolean): Outcome {
  const task = s.tasks.at(-1);
  if (!task) throw new Error("nothing to do");
  switch (task.t) {
    case "deal": {
      if (task.k >= s.players.length) {
        s.tasks.pop();
        s.tasks.push({ t: "turn", next: (s.dealer + 1) % s.players.length });
        return "silent";
      }
      const seat = (s.dealer + 1 + task.k) % s.players.length;
      const p = player(s, seat);
      const skip =
        p.status !== "active" || (p.line.length > 0 && !s.rules.dealToActivePlayersWithCards);
      if (!skip && !mayShow) return "wait";
      task.k += 1;
      if (skip) return "silent";
      const card = draw(s, rng);
      if (card === null) return "silent";
      reveal(s, seat, card, "deal");
      return "shown";
    }
    case "turn": {
      const n = s.players.length;
      const order = seatsOf(s).map((i) => (task.next + i) % n);
      const seat = order.find((i) => player(s, i).status === "active");
      if (seat === undefined) {
        endRound(s, null);
        return "silent";
      }
      const p = player(s, seat);
      if (s.deck.length + s.discard.length === 0) {
        if (!mayShow) return "wait"; // K5: no card left anywhere
        s.turn = seat;
        task.next = (seat + 1) % n;
        stay(s, seat, true);
        return "shown";
      }
      s.turn = seat;
      const empty = p.line.length === 0 && !s.rules.stayWithEmptyLine;
      s.pending = { kind: "turn", seat, canStay: !empty && !p.line.includes("zero") };
      return "silent";
    }
    case "one": {
      if (!task.drawn) {
        if (!mayShow) return "wait";
        const card = inPlay(s, task.seat) ? draw(s, rng) : null;
        task.drawn = true;
        s.discard.push("justOneMore");
        if (card === null) return "silent";
        reveal(s, task.seat, card, "one");
        return "shown";
      }
      s.tasks.pop();
      if (player(s, task.seat).status === "active") stay(s, task.seat, true);
      return "silent";
    }
    case "four": {
      if (!inPlay(s, task.seat)) {
        s.tasks.pop(); // F3: whatever was set aside is lost
        s.discard.push(...task.aside, "flipFour");
        return "silent";
      }
      if (task.left > 0) {
        if (!mayShow) return "wait";
        const card = draw(s, rng);
        task.left = card === null ? 0 : task.left - 1;
        if (card === null) return "silent";
        emit(s, { type: "draw", seat: task.seat, card, via: "four" });
        if (isNumber(card)) arrive(s, [{ seat: task.seat, card }]);
        else task.aside.push(card);
        return "shown";
      }
      s.tasks.pop();
      s.discard.push("flipFour");
      if (task.aside.length > 0) s.tasks.push({ t: "aside", seat: task.seat, cards: task.aside });
      return "silent";
    }
    case "aside": {
      const card = task.cards.shift();
      if (task.cards.length === 0) s.tasks.pop();
      if (card) s.tasks.push({ t: "resolve", card, seat: task.seat });
      return "silent";
    }
    case "resolve":
    case "take": {
      const c = choiceFor(s, task);
      if ("ask" in c) {
        s.pending = c.ask;
        s.tasks.pop();
        return "silent";
      }
      if (!mayShow) return "wait";
      s.tasks.pop();
      if ("forced" in c) c.forced();
      else {
        s.discard.push(c.fizzle);
        emit(s, { type: "fizzle", seat: c.seat, card: c.fizzle });
      }
      return "shown";
    }
  }
}

/** Runs to the next choice, the end of the round, or the next card to show. */
function run(s: GameState, rng: Rng, mayShow: boolean): void {
  let show = mayShow;
  while (s.phase === "PLAYING") {
    if (s.pending) {
      if (!player(s, s.pending.seat).left) return;
      // Somebody who left still has a card to play: the server plays it for them.
      perform(
        s,
        s.pending,
        cpuCommand(s, s.pending.seat, () => 0.5),
        rng,
      );
      continue;
    }
    const out = runTask(s, rng, show);
    if (out === "wait") return;
    if (out === "shown") show = false;
  }
}

/* ---------- commands ---------- */

function stay(s: GameState, seat: number, forced: boolean): void {
  const p = player(s, seat);
  p.status = "stayed";
  emit(s, { type: "stay", seat, points: lineScore(p.line, s.rules), forced });
}

/** Checks and performs a command for the pending choice. Returns an error reason or null. */
function perform(s: GameState, d: Decision, c: Command, rng: Rng): string | null {
  const has = (cards: CardRef[], ref: CardRef) => cards.some((x) => same(x, ref));
  switch (d.kind) {
    case "turn": {
      if (c.type !== "hit" && c.type !== "stay") return "draw or stay";
      if (c.type === "stay" && !d.canStay) return "cannot stay";
      s.pending = null;
      const task = s.tasks.at(-1);
      if (task?.t === "turn") task.next = (d.seat + 1) % s.players.length;
      if (c.type === "stay") stay(s, d.seat, false);
      else {
        const card = draw(s, rng);
        if (card !== null) reveal(s, d.seat, card, "hit");
      }
      return null;
    }
    case "target":
      if (c.type !== "target" || !d.seats.includes(c.seat)) return "target";
      s.pending = null;
      playOn(s, d.seat, d.card, c.seat);
      return null;
    case "take":
    case "discard": {
      if (c.type !== "card" || !has(d.cards, c)) return "card";
      s.pending = null;
      const ref = { seat: c.seat, card: c.card };
      if (d.kind === "take") take(s, d.thief, ref);
      else discardCard(s, d.seat, ref);
      return null;
    }
    case "swap":
      if (c.type !== "swap" || c.a.seat === c.b.seat) return "swap";
      if (!has(d.cards, c.a) || !has(d.cards, c.b)) return "swap";
      s.pending = null;
      swapCards(s, d.seat, { ...c.a }, { ...c.b });
      return null;
    case "bonus":
      if (c.type !== "bonus" || (c.seat !== null && !d.seats.includes(c.seat))) return "bonus";
      s.pending = null;
      applyAttack(s, d.seat, c.seat);
      return null;
  }
}

export function applyCommand(state: GameState, seat: number, command: Command, rng: Rng): Result {
  const refuse = (code: EngineErrorCode, reason?: string): Result => ({
    ok: false,
    error: reason === undefined ? { code } : { code, reason },
  });
  if (state.phase !== "PLAYING" || !state.pending) return refuse("E_WRONG_PHASE");
  if (state.pending.seat !== seat) return refuse("E_NOT_YOUR_TURN");
  const s = structuredClone(state);
  const problem = perform(s, s.pending as Decision, command, rng);
  if (problem !== null) return refuse("E_ILLEGAL_MOVE", problem);
  run(s, rng, false);
  s.step += 1;
  return { ok: true, state: s };
}

/** True when the game can go on without anybody choosing something. */
export function canAdvance(state: GameState): boolean {
  return state.phase === "PLAYING" && state.pending === null;
}

/** Shows the next card (or forced move) and runs on to the next choice or pause. */
export function advance(state: GameState, rng: Rng): GameState {
  if (!canAdvance(state)) return state;
  const s = structuredClone(state);
  run(s, rng, true);
  s.step += 1;
  return s;
}

export const pendingSeat = (state: GameState): number | null => state.pending?.seat ?? null;

/* ---------- rounds ---------- */

/** Cards that are neither in a pile nor in a line right now. */
export function cardsInFlight(s: GameState): CardKey[] {
  const out: CardKey[] = [];
  if (s.pending && "card" in s.pending) out.push(s.pending.card);
  for (const t of s.tasks) {
    if (t.t === "resolve") out.push(t.card);
    else if (t.t === "take") out.push("steal");
    else if (t.t === "one" && !t.drawn) out.push("justOneMore");
    else if (t.t === "four") out.push("flipFour", ...t.aside);
    else if (t.t === "aside") out.push(...t.cards);
  }
  return out;
}

function endRound(s: GameState, bonusSeat: number | null): void {
  s.discard.push(...cardsInFlight(s));
  s.tasks = [];
  s.pending = null;
  s.turn = null;
  s.result = { bonusSeat, parts: s.players.map((p) => scoreParts(p, s.rules)) };
  if (bonusSeat !== null) {
    emit(s, { type: "bonus", seat: bonusSeat });
    const others = seatsOf(s).filter((i) => i !== bonusSeat && !player(s, i).left);
    if (s.rules.brutal && others.length > 0) {
      s.pending = { kind: "bonus", seat: bonusSeat, seats: others }; // B3, B4
      return;
    }
  }
  bankRound(s);
}

function applyAttack(s: GameState, seat: number, target: number | null): void {
  if (target !== null) {
    const mine = s.result?.parts[seat];
    const theirs = s.result?.parts[target];
    if (mine && theirs) {
      mine.score -= mine.bonus;
      mine.bonus = 0;
      theirs.attack = BONUS_POINTS;
      theirs.score -= BONUS_POINTS;
    }
    emit(s, { type: "attack", seat, target });
  }
  bankRound(s);
}

/** Adds the round to the totals and looks for a winner (E1, E2). */
function bankRound(s: GameState): void {
  const scores = s.players.map((p, i) => (p.left ? 0 : (s.result?.parts[i]?.score ?? 0)));
  s.players.forEach((p, i) => {
    p.total += scores[i] ?? 0;
  });
  s.history.push(scores);
  emit(s, { type: "score", round: s.round, scores });
  const best = Math.max(...s.players.filter((p) => !p.left).map((p) => p.total));
  const top = seatsOf(s).filter((i) => !player(s, i).left && player(s, i).total === best);
  const over = best >= TARGET_SCORE && (top.length === 1 || s.rules.tieAtTop === "sharedWin");
  if (over) finish(s, top);
  else s.phase = "ROUND_END";
}

function finish(s: GameState, winners: number[]): void {
  s.phase = "GAME_OVER";
  s.pending = null;
  s.tasks = [];
  s.turn = null;
  s.winners = winners;
  emit(s, { type: "win", seats: winners });
}

function beginRound(s: GameState): void {
  s.phase = "PLAYING";
  s.result = null;
  s.turn = null;
  s.tasks = [{ t: "deal", k: 0 }];
  emit(s, { type: "round", round: s.round, dealer: s.dealer });
}

export function startNextRound(state: GameState, _rng?: Rng): GameState {
  if (state.phase !== "ROUND_END") return state;
  const s = structuredClone(state);
  for (const p of s.players) {
    s.discard.push(...p.line, ...p.after); // K1
    p.line = [];
    p.after = [];
    p.status = p.left ? "busted" : "active";
  }
  s.round += 1;
  s.dealer = (s.dealer + 1) % s.players.length;
  beginRound(s);
  s.step += 1;
  return s;
}

export interface NewGame {
  rng: Rng;
  /** Tests: cards on top of the deck, first one next. */
  stack?: readonly CardKey[];
  /** Default: random (D2). */
  dealer?: number;
  rules?: Partial<Rules>;
}

export function createGame(count: number, o: NewGame): GameState {
  if (!Number.isInteger(count) || count < ENGINE_MIN_PLAYERS || count > ENGINE_MAX_PLAYERS) {
    throw new Error("player count");
  }
  const deck = fullDeck();
  shuffle(deck, o.rng);
  const s: GameState = {
    v: 1,
    rules: { ...DEFAULT_RULES, ...o.rules },
    phase: "PLAYING",
    step: 1,
    round: 1,
    dealer: o.dealer ?? o.rng(count),
    turn: null,
    deck,
    discard: [],
    players: Array.from({ length: count }, () => ({
      status: "active" as const,
      line: [],
      after: [],
      total: 0,
      left: false,
    })),
    tasks: [],
    pending: null,
    events: [],
    eventCount: 1,
    result: null,
    history: [],
    winners: [],
  };
  beginRound(s);
  return o.stack && o.stack.length > 0 ? stackDeck(s, o.stack) : s;
}

/* ---------- leaving ---------- */

/** The player leaves for good: out of play now and in later rounds. */
export function markSeatLeft(state: GameState, seat: number, rng: Rng): GameState {
  const before = state.players[seat];
  if (!before || before.left || state.phase === "GAME_OVER") return state;
  const s = structuredClone(state);
  const p = player(s, seat);
  p.left = true;
  p.status = "busted";
  s.step += 1;
  emit(s, { type: "left", seat });
  const rest = seatsOf(s).filter((i) => !player(s, i).left);
  if (rest.length < 2) {
    finish(s, rest);
    return s;
  }
  if (s.phase !== "PLAYING") return s;
  const d = s.pending;
  if (d && d.kind !== "bonus") {
    // The open choice may have changed: ask again with the players who are still here.
    s.pending = null;
    if (d.kind === "take") s.tasks.push({ t: "take", thief: d.thief, by: d.seat });
    else if (d.kind !== "turn") s.tasks.push({ t: "resolve", card: d.card, seat: d.seat });
  } else if (d) {
    d.seats = d.seats.filter((i) => i !== seat);
  }
  run(s, rng, false);
  return s;
}

/** For someone who is away too long: stay if possible, otherwise a sensible legal choice. */
export function safeCommand(state: GameState, seat: number): Command {
  const d = state.pending;
  if (d?.kind === "turn") return { type: d.canStay ? "stay" : "hit" };
  return cpuCommand(state, seat, () => 0.5);
}

export const toJSON = (state: GameState): string => JSON.stringify(state);
export const fromJSON = (raw: string): GameState => JSON.parse(raw) as GameState;
