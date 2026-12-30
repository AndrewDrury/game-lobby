/** docs/double-trouble/SCENARIOS.md, one test per scenario, same numbers. */
import { describe, expect, it } from "vitest";
import {
  advance,
  applyCommand,
  cardDef,
  DEFAULT_RULES,
  fullDeck,
  type GameState,
  scoreParts,
  startNextRound,
} from "../src/index";
import {
  A,
  B,
  C,
  cards,
  D,
  deal,
  go,
  hit,
  k,
  ks,
  line,
  on,
  pick,
  refused,
  rng,
  type Short,
  score,
  settle,
  status,
  stay,
  swap,
  table,
  total,
} from "./helpers";

const seatsOf = (s: GameState) => (s.pending && "seats" in s.pending ? s.pending.seats : []);
const choices = (s: GameState) =>
  s.pending && "cards" in s.pending ? s.pending.cards.map((c) => [c.seat, c.card]) : [];
const canStay = (s: GameState) => s.pending?.kind === "turn" && s.pending.canStay;
const worth = (cs: Short[], brutal = false) =>
  scoreParts({ status: "active", line: ks(...cs), after: [] }, { ...DEFAULT_RULES, brutal });

describe("deck, deal and turns", () => {
  it("S01 deck", () => {
    const d = fullDeck();
    const rank = (r: number) => d.filter((c) => cardDef(c).rank === r).length;
    const kind = (x: string) => d.filter((c) => cardDef(c).kind === x).length;
    expect(d).toHaveLength(108);
    expect([kind("number"), kind("modifier"), kind("action")]).toEqual([92, 6, 10]);
    expect([rank(7), rank(13), rank(0)]).toEqual([7, 13, 1]);
  });
  it("S02 deal order", () => {
    const s = deal([5, 9, 12]);
    expect([line(s, A), line(s, B), line(s, C)]).toEqual([cards(5), cards(9), cards(12)]);
    expect(s.pending).toMatchObject({ kind: "turn", seat: A });
  });
  it("S03 modifier in the deal", () => {
    let s = deal(["-6", 9, 12]);
    expect(s.pending).toMatchObject({ kind: "target", seat: A, card: "minus6" });
    s = on(s, A, C);
    expect([line(s, A), line(s, B), line(s, C)]).toEqual([[], cards(9), cards("-6", 12)]);
  });
  it("S04 nothing to target in the deal", () => {
    for (const c of ["Steal", "Swap", "Discard"]) {
      const s = deal([c, 9, 12]);
      expect(s.discard).toEqual([k(c)]);
      expect([line(s, A), line(s, B)]).toEqual([[], cards(9)]);
    }
  });
  it("S05 swap needs two lines", () => {
    const s = deal([5, "Swap", 12]);
    expect(s.discard).toEqual(["swap"]);
    expect(line(s, C)).toEqual(cards(12));
  });
  it("S06 forced to discard your own card", () => {
    let s = on(deal([5, "Four", 10, "Discard", 11, 12, 9]), B, B);
    expect(s.pending).toMatchObject({ kind: "discard", seat: B });
    expect(choices(s)).toEqual([
      [A, "n5"],
      [B, "n10"],
      [B, "n11"],
      [B, "n12"],
    ]);
    expect(refused(s, B, { type: "stay" })).toBe(true);
    s = pick(s, B, B, 12);
    expect(line(s, C)).toEqual(cards(9));
  });
  it("S07 just one more before your deal", () => {
    const s = on(deal(["One", 8, 4]), A, B);
    expect([status(s, B), line(s, B), line(s, C)]).toEqual(["stayed", cards(8), cards(4)]);
  });
  it("S08 flip four before your deal", () => {
    const s = on(deal(["Four", 8, 4, 2, 11, 8, 6]), A, B);
    expect(status(s, B)).toBe("busted");
    expect(line(s, C)).toEqual(cards(6));
  });
  it("S09 turn passes from the player who hit", () => {
    let s = table({ lines: [[5], [9], [12]], deck: ["Four", 1, 2, 3, 4] });
    s = on(hit(s, A), A, C);
    expect(line(s, C)).toEqual(cards(12, 1, 2, 3, 4));
    expect(s.pending).toMatchObject({ kind: "turn", seat: B });
  });
  it("S10 last active player", () => {
    let s = hit(table({ lines: [[5], [9], [2, 2]], stayed: [B], busted: [C], deck: [6] }), A);
    expect(s.pending).toMatchObject({ kind: "turn", seat: A });
    s = stay(s, A);
    expect(s.phase).toBe("ROUND_END");
  });
  it("S11 empty line cannot stay", () => {
    const s = table({ lines: [[], [9], [12]] });
    expect(canStay(s)).toBe(false);
    expect(refused(s, A, { type: "stay" })).toBe(true);
    expect(canStay(table({ lines: [["-6"], [9], [12]] }))).toBe(true);
    expect(canStay(table({ lines: [[], [9], [12]], rules: { stayWithEmptyLine: true } }))).toBe(
      true,
    );
  });
  it("S12 dealer rotates", () => {
    let s = stay(table({ lines: [[5], [9], [12]], stayed: [B, C] }), A);
    const left = s.deck.length;
    s = startNextRound(s);
    expect([s.dealer, s.round, s.deck.length]).toEqual([A, 2, left]);
    s = advance(s, rng);
    expect(s.events.at(-1)).toMatchObject({ type: "draw", seat: B, via: "deal" });
  });
});

describe("busting and special numbers", () => {
  it("S13 plain bust", () => {
    let s = hit(table({ lines: [[5, 9, "-4"], [1], [2]], deck: [9] }), A);
    expect(status(s, A)).toBe("busted");
    expect(line(s, A)).toEqual(cards(5, 9, 9, "-4"));
    expect(s.discard).toEqual([]);
    s = stay(stay(s, B), C);
    expect(score(s, A)).toBe(0);
  });
  it("S14 modifiers cannot bust", () => {
    const s = on(hit(table({ lines: [[5, "-4"], [1], [2]], deck: ["-2"] }), A), A, A);
    expect(status(s, A)).toBe("active");
  });
  it("S15 unlucky 7 on a 7", () => {
    const s = hit(table({ lines: [[7, 10, "-8"], [1], [2]], deck: ["U7"] }), A);
    expect([status(s, A), line(s, A)]).toEqual(["active", cards("U7")]);
    expect([...s.discard].sort()).toEqual(cards(7, 10, "-8"));
  });
  it("S16 a 7 on the unlucky 7", () => {
    expect(status(hit(table({ lines: [["U7"], [1], [2]], deck: [7] }), A), A)).toBe("busted");
  });
  it("S17 unlucky 7 with six cards", () => {
    const s = hit(table({ lines: [[1, 2, 3, 4, 5, 6], [9], [12]], deck: ["U7"] }), A);
    expect([line(s, A), s.phase]).toEqual([cards("U7"), "PLAYING"]);
  });
  it("S18 unlucky 7 removes the zero", () => {
    let s = hit(table({ lines: [[0, 12], [1], [2]], stayed: [B, C], deck: ["U7"] }), A);
    expect(canStay(s)).toBe(true);
    s = stay(s, A);
    expect(score(s, A)).toBe(7);
  });
  it("S19 and S20 lucky 13 with a plain 13, in both orders", () => {
    for (const [first, second] of [
      ["L13", 13],
      [13, "L13"],
    ] as const) {
      const s = hit(table({ lines: [[first], [1], [2]], deck: [second] }), A);
      expect([status(s, A), worth([first, second]).score]).toEqual(["active", 26]);
    }
  });
  it("S21 third 13", () => {
    expect(status(hit(table({ lines: [["L13", 13], [1], [2]], deck: [13] }), A), A)).toBe("busted");
  });
  it("S22 the zero must hit", () => {
    expect(canStay(table({ lines: [[0, 11], [1], [2]] }))).toBe(false);
  });
  it("S23 the zero is discarded", () => {
    let s = table({ lines: [[0, 11], [9], [2]], stayed: [C], turn: B, deck: ["Discard"] });
    s = pick(hit(s, B), B, A, 0);
    expect([line(s, A), canStay(s), s.pending?.seat]).toEqual([cards(11), true, A]);
  });
  it("S24 both 13s count", () => {
    const o = { lines: [["L13", 13, 1, 2, 3, 4], [9], [12]] as Short[][], deck: [5] };
    const s = hit(table(o), A);
    expect([s.phase, score(s, A)]).toEqual(["ROUND_END", 56]);
    expect(hit(table({ ...o, rules: { lucky13PairCountsAs: 1 } }), A).phase).toBe("PLAYING");
  });
});

describe("just one more", () => {
  it("S25 zero and just one more", () => {
    let s = table({ lines: [[9], [0, 12], [2]], deck: ["One", 5] });
    s = on(hit(s, A), A, B);
    expect([line(s, B), status(s, B)]).toEqual([cards(0, 12, 5), "stayed"]);
    s = stay(stay(s, C), A);
    expect(score(s, B)).toBe(0);
  });
  it("S26 it reveals a discard", () => {
    let s = table({ lines: [[5], [9], [12]], deck: ["One", "Discard"] });
    s = on(hit(s, A), A, B);
    expect(s.pending).toMatchObject({ kind: "discard", seat: B });
    expect(choices(s)).toHaveLength(3);
    s = pick(s, B, B, 9);
    expect([line(s, B), status(s, B)]).toEqual([[], "stayed"]);
  });
  it("S27 it reveals a flip four", () => {
    const start = on(
      hit(table({ lines: [[5], [9], [12]], deck: ["One", "Four", 1, 2, 3, 4] }), A),
      A,
      B,
    );
    const c = on(start, B, C);
    expect([line(c, C), status(c, B)]).toEqual([cards(12, 1, 2, 3, 4), "stayed"]);
    const b = on(start, B, B);
    expect([line(b, B), status(b, B)]).toEqual([cards(9, 1, 2, 3, 4), "stayed"]);
  });
  it("S28 on a stayed player", () => {
    const at = (c: number) =>
      on(hit(table({ lines: [[5], [9, 10], [12]], stayed: [B], deck: ["One", c] }), A), A, B);
    expect(status(at(9), B)).toBe("busted");
    expect([status(at(3), B), line(at(3), B)]).toEqual(["stayed", cards(9, 10, 3)]);
  });
});

describe("flip four", () => {
  const four = (lines: Short[][], deck: Short[], more = {}) =>
    on(hit(table({ lines, deck: ["Four", ...deck], ...more }), A), A, B);

  it("S29 bust discards set-aside cards", () => {
    const s = four([[5], [4], [12]], ["Discard", "-6", 4, 1]);
    expect(status(s, B)).toBe("busted");
    expect([...s.discard].sort()).toEqual(cards("Four", "Discard", "-6"));
    expect(s.deck.at(-1)).toBe("n1");
  });
  it("S30 set-aside cards in order", () => {
    let s = four([[1], [9], [2]], ["Steal", 3, "-10", 6]);
    expect(line(s, B)).toEqual(cards(9, 3, 6));
    expect(s.pending).toMatchObject({ kind: "target", seat: B, card: "steal" });
    s = pick(on(s, B, B), B, A, 1);
    expect(s.pending).toMatchObject({ kind: "target", seat: B, card: "minus10" });
  });
  it("S31 bonus stops everything", () => {
    const s = four([[9], [1, 2, 3, 4, 5], [12]], ["Swap", 6, 8, 10]);
    expect([s.phase, score(s, B), s.deck.at(-1)]).toEqual(["ROUND_END", 44, "n10"]);
    expect(s.discard).toContain("swap");
  });
  it("S32 unlucky 7 in the middle", () => {
    const s = four([[5], [7, 12], [2]], [3, "-4", "U7", 10]);
    expect(line(s, B)).toEqual(cards("U7", 10));
    expect(s.pending).toMatchObject({ kind: "target", seat: B, card: "minus4" });
    const wiped = four([[5], [7, 12], [2]], [3, "-4", "U7", 10], {
      rules: { unlucky7WipesSetAsideCards: true },
    });
    expect(wiped.pending).toMatchObject({ kind: "turn" });
    expect(wiped.discard).toContain("minus4");
  });
  it("S33 bust while resolving set-aside cards", () => {
    let s = four([[2], [5], [1]], ["One", 6, "Steal", 8, 6]);
    s = on(s, B, B);
    expect(status(s, B)).toBe("busted");
    expect(s.pending).toMatchObject({ kind: "target", seat: B, card: "steal" });
    expect(seatsOf(s)).toEqual([A, C]);
    s = on(s, B, A);
    expect([line(s, A), line(s, C)]).toEqual([cards(2, 1), []]);
  });
  it("S34 nested flip four", () => {
    let s = four([[1], [12], [2]], ["Four", "-2", 3, 6, 9, "-8", 10, 11]);
    expect(line(s, B)).toEqual(cards(12, 3, 6));
    s = on(s, B, C);
    expect(line(s, C)).toEqual(cards(2, 9, 10, 11));
    expect(s.pending).toMatchObject({ kind: "target", seat: C, card: "minus8" });
    s = on(s, C, A);
    expect(s.pending).toMatchObject({ kind: "target", seat: B, card: "minus2" });
  });
  it("S35 on a stayed player", () => {
    let s = four([[1], [5], [2]], [6, "Steal", 8, 9], { stayed: [B] });
    expect(line(s, B)).toEqual(cards(5, 6, 8, 9));
    s = pick(on(s, B, B), B, A, 1);
    expect([status(s, B), line(s, B)]).toEqual(["stayed", cards(5, 6, 8, 9, 1)]);
  });
  it("S36 bonus by a stayed player", () => {
    const s = four([[9], [1, 2, 3, 4, 5, 6], [12]], [8], { stayed: [B] });
    expect([s.phase, score(s, B)]).toEqual(["ROUND_END", 44]);
  });
});

describe("swap", () => {
  it("S37 double bust", () => {
    let s = hit(table({ lines: [[10, 11], [10, 11], [3]], turn: C, deck: ["Swap"] }), C);
    s = swap(s, C, [A, 10], [B, 11]);
    expect([status(s, A), status(s, B), status(s, C)]).toEqual(["busted", "busted", "active"]);
    expect(line(s, A)).toEqual(cards(11, 11));
  });
  it("S38 same rank out and in", () => {
    let s = hit(table({ lines: [[10, 4], [10, 5], [3]], deck: ["Swap"] }), A);
    s = swap(s, A, [A, 10], [B, 10]);
    expect([line(s, A), line(s, B)]).toEqual([cards(10, 4), cards(10, 5)]);
    expect(status(s, A)).toBe("active");
  });
  it("S39 swapping the unlucky 7", () => {
    const s = hit(table({ lines: [[7, 3, "-2"], ["U7", 9], [12]], deck: ["Swap"] }), A);
    const one = swap(s, A, [A, 3], [B, "U7"]);
    expect([line(one, A), line(one, B)]).toEqual([cards("U7"), cards(9, 3)]);
    const two = swap(s, A, [A, 7], [B, "U7"]);
    expect([line(two, A), line(two, B), status(two, A)]).toEqual([
      cards("U7"),
      cards(9, 7),
      "active",
    ]);
  });
  it("S40 swap breaks a pair of 13s", () => {
    let s = hit(table({ lines: [["L13", 13], [13, 2], [5]], turn: C, deck: ["Swap"] }), C);
    s = swap(s, C, [A, "L13"], [B, 13]);
    expect([status(s, A), line(s, B)]).toEqual(["busted", cards(2, "L13")]);
  });
  it("S41 bonus by swap", () => {
    let s = hit(table({ lines: [[1, 2, 3, 4, 5, 6, "-8"], [9], [12]], deck: ["Swap"] }), A);
    s = swap(s, A, [A, "-8"], [B, 9]);
    expect([s.phase, score(s, A), score(s, B)]).toEqual(["ROUND_END", 45, 0]);
  });
  it("S42 illegal choices", () => {
    const s = hit(table({ lines: [[5, 6], [9], [2, 2]], busted: [C], deck: ["Swap"] }), A);
    const no = (a: [number, Short], b: [number, Short]) =>
      refused(s, A, {
        type: "swap",
        a: { seat: a[0], card: k(a[1]) },
        b: { seat: b[0], card: k(b[1]) },
      });
    expect(no([A, 5], [A, 6])).toBe(true);
    expect(no([A, 5], [C, 2])).toBe(true);
    expect(no([A, 5], [B, "Swap"])).toBe(true);
    expect(no([A, 5], [B, 9])).toBe(false);
  });
});

describe("steal", () => {
  it("S43 forcing somebody to steal", () => {
    const s = on(deal([13, 13, "Steal"]), C, A);
    expect([status(s, A), line(s, A), line(s, B)]).toEqual(["busted", cards(13, 13), []]);
  });
  it("S44 who can be thief", () => {
    let s = hit(table({ lines: [[5], [], []], deck: ["Steal"] }), A);
    expect(seatsOf(s)).toEqual([B, C]);
    s = on(s, A, C);
    expect(line(s, C)).toEqual(cards(5));
  });
  it("S45 stealing a minus card", () => {
    const s = on(hit(table({ lines: [[5], [6, "-10"], [8]], deck: ["Steal"] }), A), A, C);
    expect(s.pending).toMatchObject({ kind: "take", seat: C, thief: C });
    const done = pick(s, C, B, "-10");
    expect([line(done, B), line(done, C)]).toEqual([cards(6), cards(8, "-10")]);
    const byDrawer = table({
      lines: [[5], [6, "-10"], [8]],
      deck: ["Steal"],
      rules: { stealCardChosenBy: "drawer" },
    });
    expect(on(hit(byDrawer, A), A, C).pending).toMatchObject({ kind: "take", seat: A, thief: C });
  });
  it("S46 bonus by steal", () => {
    const o = { lines: [[1, 2, 3, 4, 5, 6], [12], []], deck: ["Steal"] };
    const s = on(hit(table(o), A), A, A);
    expect([s.phase, score(s, A)]).toEqual(["ROUND_END", 48]);
  });
  it("S47 stealing the zero from an active player", () => {
    let s = table({ lines: [[0, 9], [12], [5]], stayed: [B], turn: C, deck: ["Steal"] });
    s = pick(on(hit(s, C), C, B), B, A, 0);
    expect([line(s, A), s.pending?.seat, canStay(s)]).toEqual([cards(9), A, true]);
    s = stay(stay(s, A), C);
    expect([status(s, B), score(s, B)]).toEqual(["stayed", 0]);
  });
  it("S48 only one player in play", () => {
    const alone = (c: Short) =>
      hit(table({ lines: [[5], [9, 9], [2, 2]], busted: [B, C], deck: [c] }), A);
    for (const c of ["Steal", "Swap"]) {
      expect([line(alone(c), A), alone(c).discard]).toEqual([cards(5), [k(c)]]);
    }
    const s = alone("Discard");
    expect([line(s, A), canStay(s)]).toEqual([[], false]);
  });
});

describe("modifiers", () => {
  it("S49 last player keeps the modifier", () => {
    const s = hit(table({ lines: [[12], [9, 9], [2, 2]], busted: [B, C], deck: ["/2"] }), A);
    expect([line(s, A), s.pending?.kind]).toEqual([cards(12, "/2"), "turn"]);
  });
  it("S50 a stayed player is a legal target", () => {
    let s = hit(table({ lines: [[5], [12, 11], [2]], stayed: [B], deck: ["-10"] }), A);
    expect(seatsOf(s)).toContain(B);
    s = on(s, A, B);
    expect(worth([12, 11, "-10"]).score).toBe(13);
    expect(line(s, B)).toEqual(cards(12, 11, "-10"));
  });
});

describe("scoring", () => {
  it("S51 to S55 examples", () => {
    expect(worth([3, 11, 5, 7, 10, 8, 4, "/2", "-4"]).score).toBe(35);
    expect(worth([12, 9, 4, "/2", "-2"]).score).toBe(10);
    expect(worth([0, 1, 2, 3, 4, 5, 6, "/2", "-10", "-8"]).score).toBe(15);
    expect(worth([0, 12, 11, 10]).score).toBe(0);
    expect(worth([5, "-10"]).score).toBe(0);
    expect(worth(["-6"]).score).toBe(0);
  });
  it("S56 round ended by a bonus", () => {
    const s = hit(
      table({
        lines: [
          [1, 2, 3, 4, 5, 6],
          [12, 9, "-4"],
          [0, 13],
          [10, 10],
        ],
        stayed: [C],
        busted: [D],
        deck: [8],
      }),
      A,
    );
    expect([A, B, C, D].map((i) => score(s, i))).toEqual([44, 17, 0, 0]);
  });
});

describe("deck running out", () => {
  it("S57 reshuffle in the middle of a round", () => {
    const s0 = table({ lines: [[5, 9], [12, 12], [1]], busted: [B], only: true });
    const pile = s0.discard.length;
    const r = applyCommand(s0, A, { type: "hit" }, rng);
    if (!r.ok) throw new Error();
    expect([r.state.deck.length, r.state.discard.length]).toEqual([pile - 1, 0]);
    expect(line(r.state, B)).toEqual(cards(12, 12));
  });
  it("S58 reshuffle in the middle of a flip four", () => {
    const s0 = table({ lines: [[5], [9], [1]], only: true, deck: ["Four", "-6"] });
    let r = applyCommand(s0, A, { type: "hit" }, rng);
    if (r.ok) r = applyCommand(r.state, A, { type: "target", seat: B }, rng);
    if (!r.ok) throw new Error();
    let s = advance(r.state, rng);
    expect(s.tasks.at(-1)).toMatchObject({ t: "four", left: 3, aside: ["minus6"] });
    s = advance(s, rng);
    expect(s.deck).not.toContain("minus6");
    expect(s.deck.filter((c) => c === "flipFour").length).toBeLessThan(2);
    expect(s.discard).toEqual([]);
  });
  it("S59 both piles empty", () => {
    const s = table({ lines: [[0, 5], [9], [1]], stayed: [B, C], only: "none" });
    expect([status(s, A), s.phase, score(s, A)]).toEqual(["stayed", "ROUND_END", 0]);
  });
});

describe("end of the game", () => {
  it("S60 highest total wins", () => {
    const s = stay(
      table({
        lines: [[12], [13, 12, 5], [9, 9]],
        stayed: [B],
        busted: [C],
        totals: [190, 185, 100],
      }),
      A,
    );
    expect([total(s, A), total(s, B), total(s, C)]).toEqual([202, 215, 100]);
    expect([s.phase, s.winners]).toEqual(["GAME_OVER", [B]]);
  });
  it("S61 exactly 200", () => {
    const s = stay(table({ lines: [[10], [5], [9]], stayed: [B, C], totals: [190, 100, 100] }), A);
    expect(s.winners).toEqual([A]);
  });
  it("S62 tie", () => {
    const o = { lines: [[5], [5], [9]], stayed: [B, C], totals: [200, 200, 190] };
    const s = stay(table(o), A);
    expect([s.phase, s.winners]).toEqual(["ROUND_END", []]);
    expect(settle(startNextRound(s)).round).toBe(2);
    const shared = stay(table({ ...o, rules: { tieAtTop: "sharedWin" } }), A);
    expect(shared.winners).toEqual([A, B]);
  });
});

describe("brutal mode", () => {
  const rules = { brutal: true };
  it("S63 negative round", () => {
    expect(worth([5, "-10"], true).score).toBe(-5);
  });
  it("S64 minus card for a busted player", () => {
    let s = hit(
      table({
        lines: [[5], [9, 9, "-4"], [12]],
        busted: [B],
        stayed: [C],
        deck: ["-10", "/2"],
        rules,
      }),
      A,
    );
    s = on(s, A, B);
    s = on(hit(s, A), A, B);
    s = stay(s, A);
    expect(score(s, B)).toBe(-10);
  });
  it("S65 the last player in play may give it away", () => {
    const o = { lines: [[5], [9, 9], [2, 2]], busted: [B, C], deck: ["-8"], rules };
    expect(seatsOf(hit(table(o), A))).toEqual([A, B, C]);
  });
  it("S66 zero with minus cards", () => {
    expect(worth([0, 12, "-10"], true).score).toBe(0);
  });
  const attack = (lineB: Short[], target: number | null, totals: number[], lineA: Short[]) => {
    const s = hit(
      table({ lines: [lineA, lineB, [3, 3]], stayed: [B], busted: [C], deck: [8], totals, rules }),
      A,
    );
    expect(s.pending).toMatchObject({ kind: "bonus", seat: A, seats: [B, C] });
    return go(s, A, { type: "bonus", seat: target });
  };
  it("S67 attack instead of bonus", () => {
    const s = attack([7], B, [0, 0, 0], [1, 2, 3, 4, 5, 6]);
    expect([score(s, A), score(s, B), total(s, B)]).toEqual([29, -8, -8]);
  });
  it("S68 attack on the zero", () => {
    expect(score(attack([0, 12], B, [0, 0, 0], [1, 2, 3, 4, 5, 6]), B)).toBe(-15);
  });
  it("S69 attack prevents a win", () => {
    const base = [1, 2, 3, 4, 5, 6]; // + 8 = 29
    const plus = attack([8], null, [100, 195, 50], base);
    expect([total(plus, A), total(plus, B), total(plus, C)]).toEqual([144, 203, 50]);
    expect(plus.winners).toEqual([B]);
    const minus = attack([8], B, [100, 195, 50], base);
    expect([total(minus, A), total(minus, B), total(minus, C)]).toEqual([129, 188, 50]);
    expect(minus.phase).toBe("ROUND_END");
  });
});
