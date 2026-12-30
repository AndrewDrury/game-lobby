/** Small view-derived helpers shared by the game screen components. */
import { type CardKey, type Command, cardDef, type Decision } from "@dt/engine";
import type { ViewMessage, ViewPlayer, ViewSeat } from "@dt/protocol";
import { type MessageKey, t, tn } from "../i18n";

/** Room code of the demo page; its games leave no trace on the device. */
export const DEMO_CODE = "DEMO";

export interface TablePlayer extends ViewPlayer {
  /** Seat index: the engine's number for this player. */
  seat: number;
}

/** Players with their seat index, in turn order. */
export function tablePlayers(view: ViewMessage): TablePlayer[] {
  return (view.game?.players ?? []).map((p, seat) => ({ ...p, seat }));
}

/** Everybody but you, starting with the player after you (the order in which turns come round). */
export function opponents(view: ViewMessage): TablePlayer[] {
  const all = tablePlayers(view);
  const me = view.you.seat;
  if (me === null) return all;
  return [...all.slice(me + 1), ...all.slice(0, me)];
}

export function seatInfo(view: ViewMessage, seat: number): ViewSeat | undefined {
  const id = view.game?.players[seat]?.seatId;
  return view.seats.find((s) => s.seatId === id);
}

/** Display name for a seat index (names always come from `view.seats`). */
export function seatName(view: ViewMessage, seat: number): string {
  return seatInfo(view, seat)?.name ?? t("player.fallback", { n: seat + 1 });
}

/** A minus sign, not a hyphen. */
export const signed = (n: number): string => (n < 0 ? `−${-n}` : String(n));

/** What is printed on the card; actions print a picture instead. */
export function cardFace(card: CardKey): string {
  if (card === "half") return "½";
  const { rank, minus } = cardDef(card);
  if (rank !== undefined) return String(rank);
  return minus !== undefined ? `−${minus}` : "";
}

/** Name for sentences and screen readers: "8", "−4", "Wipeout 7", "Steal". */
export function cardName(card: CardKey): string {
  const { kind } = cardDef(card);
  const plain = kind === "number" ? /^n\d/.test(card) : card !== "half";
  if (plain && kind !== "action") return cardFace(card);
  return t(`card.${card}` as MessageKey);
}

/** The seat that has to choose now; null while cards come up by themselves. */
export const pendingSeat = (view: ViewMessage): number | null => view.game?.pending?.seat ?? null;

/** A forced run of cards that is still coming up ("Four More", "Last Call"). */
const runningNow = (view: ViewMessage) =>
  view.game?.pending ? undefined : [...(view.game?.running ?? [])].reverse()[0];

/** Whom the table is about right now: who decides, who draws forced cards, else whose turn it is. */
export function actingSeat(view: ViewMessage): number | null {
  const g = view.game;
  if (g?.phase !== "PLAYING") return null;
  return g.pending?.seat ?? runningNow(view)?.seat ?? g.turn;
}

/** The seat in the middle of a forced run, if any. */
export const drawingSeat = (view: ViewMessage): number | null => runningNow(view)?.seat ?? null;

/** Your decision, if the game waits for you. */
export function myDecision(view: ViewMessage): Decision | null {
  const d = view.game?.phase === "GAME_OVER" ? null : view.game?.pending;
  return d && d.seat === view.you.seat ? d : null;
}

/** Ranks in this line that bust it when they come up again, smallest first. */
export function bustRanks(line: readonly CardKey[]): number[] {
  const seen = line.map((c) => cardDef(c).rank).filter((r) => r !== undefined);
  const thirteens = seen.filter((r) => r === 13).length;
  // One 13 next to the twin card is fine, so 13 is only dangerous with a full pair or a plain 13.
  const safe13 = line.includes("lucky13") && thirteens < 2;
  return [...new Set(seen)].filter((r) => r !== 13 || !safe13).sort((a, b) => a - b);
}

export const numberCount = (line: readonly CardKey[]): number =>
  line.filter((c) => cardDef(c).kind === "number").length;

/** One short sentence: what the game is waiting for. */
export function decisionText(view: ViewMessage, d: Decision): string {
  const mine = d.seat === view.you.seat;
  const name = seatName(view, d.seat);
  switch (d.kind) {
    case "turn":
      return mine ? t(d.canStay ? "ask.turn" : "ask.mustDraw") : t("wait.turn", { name });
    case "target":
      if (mine && d.card === "steal") return t("ask.stealer");
      if (mine && d.card === "flipFour") return t("ask.four");
      if (mine && d.card === "justOneMore") return t("ask.one");
      return mine
        ? t("ask.target", { card: cardName(d.card) })
        : t("wait.target", { name, card: cardName(d.card) });
    case "bonus":
      return mine ? t("ask.bonus") : t("wait.bonus", { name });
    default:
      return mine ? t(`ask.${d.kind}`) : t("wait.card", { name, card: cardName(d.card) });
  }
}

/** The question somebody is thinking about; their name is already in front of it. */
export function questionText(view: ViewMessage): string {
  const d = view.game?.pending;
  if (!d || d.seat === view.you.seat) return statusText(view);
  if (d.kind === "turn") return t(d.canStay ? "ask.turn" : "action.draw");
  if (d.kind === "target") return t("ask.target", { card: cardName(d.card) });
  return d.kind === "bonus" ? "+15 / −15" : cardName(d.card);
}

/** What the table is doing, as a full sentence. */
export function statusText(view: ViewMessage): string {
  const g = view.game;
  if (!g) return "";
  if (g.phase === "GAME_OVER") return t("status.gameOver");
  if (g.phase === "ROUND_END") return t("status.roundOver", { n: g.round });
  if (g.pending) return decisionText(view, g.pending);
  const run = runningNow(view);
  if (run) return run.left > 0 ? tn("stage.left", run.left) : t("stage.aside");
  return g.dealing ? t("status.dealing") : t("status.drawing");
}

/** What you can expect while others play: "You're next", "2 players before you" … */
export function waitText(view: ViewMessage): string {
  const g = view.game;
  const me = view.you.seat;
  const mine = me === null ? undefined : g?.players[me];
  if (!g || me === null || !mine || g.phase !== "PLAYING" || g.dealing) return statusText(view);
  if (mine.status === "busted") return t("wait.out");
  if (mine.status === "stayed") return t("wait.stayed", { points: signed(mine.points) });
  if (drawingSeat(view) === me) return t("turn.youDraw");
  const forced = drawingSeat(view);
  if (forced !== null) return t("turn.draws", { name: seatName(view, forced) });
  if (g.turn === null || g.turn === me) return statusText(view);
  const n = g.players.length;
  let before = 0;
  for (let s = g.turn; s !== me; s = (s + 1) % n)
    if (g.players[s]?.status === "active") before += 1;
  return before <= 1 ? t("wait.next") : tn("wait.before", before);
}

/** Totals already include a finished round; the table shows them without it, next to its points. */
export function totalBefore(view: ViewMessage, p: TablePlayer): number {
  const g = view.game;
  if (!g || g.phase === "PLAYING") return p.total;
  return p.total - (g.history[g.history.length - 1]?.[p.seat] ?? 0);
}

export type Send = (command: Command) => void;

/** "2–1–0" (wins–ties–losses). */
export function recordText(r: { wins: number; ties: number; losses: number }): string {
  return `${r.wins}–${r.ties}–${r.losses}`;
}

/** Screen-reader spelling of a record: "2 wins, 1 tie, 0 losses". */
export function recordLabel(r: { wins: number; ties: number; losses: number }): string {
  return [tn("record.wins", r.wins), tn("record.ties", r.ties), tn("record.losses", r.losses)].join(
    ", ",
  );
}

/** The winners as a tie/win summary. */
export function tieInfo(view: ViewMessage): {
  winnerSeats: number[];
  tie: boolean;
  allTied: boolean;
} {
  const winnerSeats = view.game?.winners ?? [];
  const tie = winnerSeats.length > 1;
  return {
    winnerSeats,
    tie,
    allTied: tie && winnerSeats.length === (view.game?.players.length ?? 0),
  };
}
