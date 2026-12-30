# Double Trouble: rules specification

Double Trouble is our working name for a digital version of **Flip 7: With a Vengeance** (The Op / USAopoly, 2026, designed by Eric Olsen and Alyssa Swatek). That edition is the one with Unlucky 7 and Lucky 13: both cards are in its official rulebook [RB p2, p8, p9]. It is a standalone game, not an add-on to the original Flip 7.

This text is written in our own words. Data is in [rules.json](rules.json), test examples in [SCENARIOS.md](SCENARIOS.md). If the files disagree, this file wins and the other one has a bug.

## How to read the tags

Every rule has an ID and one tag:

| Tag | Meaning |
|---|---|
| **[OFFICIAL]** | Stated by the publisher: the rulebook (RB, with printed page) or the publisher's FAQ for this edition (FAQ). |
| **[SECONDARY]** | Not stated there. Supported by independent sources, or by the publisher's text for the *original* Flip 7 (ORB, OFAQ). |
| **[DECISION]** | Our own choice, because sources are silent or conflict. Not an official rule. `Q` numbers point to the [open questions](#12-open-questions). |

Source codes are listed in [section 13](#13-sources).

---

## 1. Terms and state

- **Line**: all face-up Number and Modifier cards a player has on the table. Action cards are never part of a line.
- **Status**: each player is exactly one of `active`, `stayed`, `busted`.
- **In play**: not busted, so `active` or `stayed`.
- **Drawer**: the player for whom a card was flipped from the deck. The drawer makes the choices for that card, unless a rule says otherwise.
- **Set-aside cards**: Action and Modifier cards revealed by a Flip Four and waiting to be resolved. They belong to no line.
- **Seven-card bonus**: our name for what the original calls "Flip 7".

| ID | Rule | Tag |
|---|---|---|
| T1 | A stayed player's cards stay on the table and can still be affected until the round ends. Nothing is banked early. | [OFFICIAL] RB p3, p4, p5 |
| T2 | All cards in lines, set-aside cards and the size of the deck are public. The order of the deck is hidden. | [DECISION] |

## 2. Players

| ID | Rule | Tag |
|---|---|---|
| P1 | The box says 3 or more players. | [OFFICIAL] RB back cover |
| P2 | One deck is meant for up to 18 players. Above that the publisher recommends a second deck. We support one deck only, so 18 is the hard maximum. | Limit of 18: [OFFICIAL] RB p2. One deck only: [DECISION] |
| P3 | Default minimum is 3. No rule below depends on that, so an engine must also work correctly with 2. For one or two people the rulebook only suggests counting how many rounds it takes to reach 200 (RB p7). | Minimum: [OFFICIAL] RB back cover. Allowing 2: [DECISION] Q1 |

## 3. Deck

108 cards. [OFFICIAL] RB p2 and p3 (counts are printed next to each card; the total is printed as well).

| Group | Cards | Count |
|---|---|---:|
| Plain numbers | 13 ×12, 12 ×12, 11 ×11, 10 ×10, 9 ×9, 8 ×8, 7 ×6, 6 ×6, 5 ×5, 4 ×4, 3 ×3, 2 ×2, 1 ×1 | 89 |
| Special numbers | Zero (0), Unlucky 7 (7), Lucky 13 (13), one each | 3 |
| Modifiers | −2, −4, −6, −8, −10, ÷2, one each | 6 |
| Actions | Just One More, Flip Four, Swap, Steal, Discard, two each | 10 |
| **Total** | | **108** |

So there are thirteen 13s including Lucky 13, and seven 7s including Unlucky 7. The only 0 is the Zero. Special numbers are Number cards in every respect, plus their own effect.

## 4. Setup, deal and dealer

| ID | Rule | Tag |
|---|---|---|
| D1 | At the start of the game, shuffle all 108 cards and pick a dealer. | [OFFICIAL] RB p4 |
| D2 | The first dealer is picked at random. | [DECISION] |
| D3 | At the start of each round all players are `active` with an empty line. One card each is dealt face up, starting at the dealer's left and going clockwise. The dealer is a player and is dealt last. | Order: [OFFICIAL] RB p4. Dealer plays: [SECONDARY] ORB |
| D4 | An Action or Modifier card that comes up in the deal pauses the deal and is resolved completely first. Then the deal goes on with the next player. The player who got that card does not get a replacement, so some players may start with several cards and others with none. | [OFFICIAL] RB p5 |
| D5 | When the deal reaches a player who is no longer `active`, skip that player. | [DECISION] Q2 |
| D6 | When the deal reaches a player who is still `active` but already holds cards (from a Flip Four, for example), deal them their one card as normal. This card can bust them or complete the seven-card bonus. | [DECISION] Q2 |
| D7 | After each round the player on the dealer's left becomes the dealer. | [OFFICIAL] RB p6 |

## 5. Turns

| ID | Rule | Tag |
|---|---|---|
| U1 | After the deal, turns go clockwise, starting at the dealer's left. Skip players who are not `active`. | [SECONDARY] ORB (in turn), 2222-42 |
| U2 | On a turn, an active player makes one choice: **hit** (one card is flipped and fully resolved) or **stay** (status becomes `stayed`). Then the turn passes on. A hit that shows an Action or Modifier card is still the whole turn. | Choice: [OFFICIAL] RB p3, p5. One card per turn: [SECONDARY] OFAQ |
| U3 | After any effects, the turn always passes to the next active player clockwise from the player whose turn it was, no matter who was affected by an Action card. If only one active player is left, that player keeps taking turns. | First sentence: [SECONDARY] Dized FAQ for the original game. Second: [DECISION], follows from it |
| U4 | A player who holds the Zero may not choose to stay. | [OFFICIAL] RB p8 |
| U5 | A player with an empty line may not choose to stay. Any card, including a Modifier, is enough to be allowed to stay. | [DECISION] Q3. The original game has this rule (ORB); this edition does not mention it |
| U6 | A stayed player never becomes active again in that round, whatever happens to their line. | Playing an Action on them: [OFFICIAL] RB p9. Other effects, such as losing all cards: [DECISION] |
| U7 | Lines may become empty during a round. Status does not change because of that. An active player with an empty line falls under U5. | [DECISION] |

## 6. Number cards, busting and the seven-card bonus

A Number card can enter a line from the deck, by Steal or by Swap. The same procedure applies each time.

### Arrival procedure

1. Add the card to the line.
2. If it is the **Unlucky 7**: discard every other card in this line (Numbers and Modifiers). The player does not bust. Go to step 4.
3. **Bust check** on the whole line. The line is legal if every rank appears at most once, with one exception: rank 13 may appear twice while one of the two is the Lucky 13. If it is not legal, the player busts. Stop.
4. **Bonus check.** If the line has seven Number cards, the player has the seven-card bonus and the round ends at once (R2).

| ID | Rule | Tag |
|---|---|---|
| N1 | A second Number card of a rank you already have makes you bust. | [OFFICIAL] RB p1, p3 |
| N2 | Cards received by Swap or Steal can bust you too, also if you had already stayed. | [OFFICIAL] FAQ (Swap, Steal). For stayed players: [DECISION], follows from RB p9 |
| N3 | Busting: status becomes `busted`, all your cards including the one that caused it are turned face down and stay in front of you until the round ends. They are out of play: they have no effect and cannot be chosen for anything (Brutal mode: see B5). | [OFFICIAL] RB p3 (face down, out of play), p6 (they stay on the table, also in a reshuffle). The FAQ says once that a player who busts "discards" the cards; we follow RB p6 |
| N4 | Modifiers and Actions never cause a bust and never count towards the seven cards. | Modifiers: [OFFICIAL] RB p12. Actions: [OFFICIAL], they are never in a line (RB p9) |
| N5 | The bonus needs seven Number cards of different ranks. The Zero and the Unlucky 7 count like any other. | [OFFICIAL] RB p4, p8 (Zero). Unlucky 7: follows from being a Number card (RB p2) |
| N6 | Exception to N5: the Lucky 13 and one plain 13 count as **two** of the seven. In a legal line, "seven Number cards" is therefore the full test. | [DECISION] Q4. RB p9 says both count towards the bonus, but p4 and p5 ask for seven *different* numbers. Most secondary sources count two, a few count one |
| N7 | The bonus can be reached by any arrival: deck, Steal or Swap. | [SECONDARY] developer reply quoted by RulesPal (Steal); other sources for Swap. RB only speaks of flipping |
| N8 | A stayed player who reaches seven Number cards also gets the bonus and ends the round. | [DECISION] |

### Special numbers

Their effects start when you get the card and end when it leaves your line [OFFICIAL] RB p8. They can be stolen and swapped [OFFICIAL] RB p8. They can be discarded too [OFFICIAL] FAQ: Discard may take any card on the table.

| ID | Rule | Tag |
|---|---|---|
| Z1 | **Zero**: rank 0, value 0. If you hold it at scoring without the seven-card bonus, your round score is 0. With the bonus you score normally (section 10). | [OFFICIAL] RB p8 |
| Z2 | The Zero only affects the current round, not your total from earlier rounds. | [SECONDARY] customer service reply quoted by RulesPal. RB p8 says "total score", which could be misread |
| Z3 | Just One More beats U4: a player with the Zero who is hit by it takes the card and must stay. | [SECONDARY] Geeky Hobbies; RB p8 hints at it |
| Z4 | A stayed player who receives the Zero stays stayed and scores 0, unless they get the bonus. | [SECONDARY] RulesPal (marked unconfirmed), OGR |
| S1 | **Unlucky 7**: rank 7, value 7. When it arrives, everything else in your line is discarded and you cannot bust on it, even if you had a 7. It never completes the seven-card bonus, because you have one card left. | Wipe, no bust: [OFFICIAL] RB p8, FAQ. Last sentence follows from it |
| S2 | A plain 7 that arrives while you hold the Unlucky 7 makes you bust. | [OFFICIAL] FAQ |
| S3 | The wipe also happens when the Unlucky 7 arrives by Steal or Swap. | [SECONDARY] RulesPal and others; RB p8 ("when you get them") supports it, but does not name this case |
| S4 | During a Flip Four the wipe happens at once and the remaining flips go on. Set-aside cards are not wiped, because they are not in a line. | Wipe at once: [OFFICIAL] RB p8. Set-aside cards: [DECISION] Q5 |
| L1 | **Lucky 13**: rank 13, value 13. While you hold it you may have one plain 13 as well. Both score. A third 13 makes you bust. | [OFFICIAL] RB p9 |
| L2 | The order does not matter: Lucky 13 may arrive when you already have a plain 13. | [SECONDARY] RulesPal. The card text supports it |
| L3 | If the Lucky 13 leaves by Steal or Discard, one plain 13 is left. That is legal. If a Swap replaces your Lucky 13 by a plain 13 while you already have a plain 13, you hold two plain 13s and bust. | [DECISION], follows from RB p8 (effect ends when the card leaves) |

## 7. Modifier cards

| ID | Rule | Tag |
|---|---|---|
| M1 | The drawer must give the card to one player in play: themselves or any other, active or stayed. It goes into that player's line immediately. | [OFFICIAL] RB p11 |
| M2 | If the drawer is the only player in play, the drawer must keep it. | [OFFICIAL] RB p11 |
| M3 | A player may hold any number of Modifiers. | [DECISION], no limit is mentioned |
| M4 | Modifiers in a line can be swapped and discarded. | [OFFICIAL] RB p12 |
| M5 | Modifiers in a line can be stolen. | [SECONDARY] "any card" in RB p10 and BGA; RB p12 does not list stealing |
| M6 | If the drawer has busted by the time a set-aside Modifier is resolved (A9), they still choose who gets it, among the players in play. If there are none, discard it. | [DECISION] |

## 8. Action cards

### General

| ID | Rule | Tag |
|---|---|---|
| A1 | An Action card is resolved as soon as it is revealed. Only a Flip Four postpones this (F4). | [OFFICIAL] RB p9, p11 |
| A2 | Only players in play can be affected, including the drawer and stayed players. Busted players and their cards never can. | [OFFICIAL] RB p9 |
| A3 | If the drawer is the only player in play, they must play it on themselves. | [OFFICIAL] RB p9 |
| A4 | Using the card is mandatory if any legal use exists, even if every legal use hurts the drawer. | [OFFICIAL] FAQ |
| A5 | A Swap, Steal or Discard without any legal use is discarded without effect. | Early in the round: [OFFICIAL] RB p11, FAQ. Later in the round: [DECISION], same treatment |
| A6 | Just One More and Flip Four always have a legal use while anybody is in play. If nobody is in play, any Action card is discarded without effect. | [DECISION] |
| A7 | Action cards are single use. They go to the discard pile and can never be stolen, swapped or discarded by another card. | Single use: [OFFICIAL] RB p9. Not selectable: [SECONDARY] RulesPal, and the Just One More answer in FAQ |
| A8 | A stayed player who is affected resolves everything that follows, but remains stayed. | [OFFICIAL] RB p9, FAQ |
| A9 | A player who busts while resolving the set-aside cards of their own Flip Four still resolves the remaining ones and makes all choices for them. | Actions: [OFFICIAL] FAQ. Modifiers and "makes the choices": [DECISION] |

### Who chooses

| Card | Drawer chooses | Then |
|---|---|---|
| Just One More | the player who takes the card | that player resolves what they flip |
| Flip Four | the player who takes the cards | that player resolves what they flip |
| Steal | the thief | the **thief** chooses which card to take |
| Swap | both cards | nobody else chooses |
| Discard | the player and the card | nobody else chooses |

- Just One More and Flip Four: [OFFICIAL] RB p10; that the target makes the choices for flipped **Action** cards is [OFFICIAL] too (RB p10, FAQ). For flipped **Modifier** cards it is [SECONDARY] (RulesPal, marked unconfirmed).
- Steal: [OFFICIAL] FAQ. Its example lets one player give the Steal to another, who then must steal and busts.
- Swap and Discard: [SECONDARY], sources conflict, Q6. RB p10 describes both from the point of view of the person playing the card ("you decide" for Discard), and RulesPal and Geeky Hobbies read it that way. But the FAQ's Steal example could be read as "the receiver acts" for these cards too.

### Just One More (2 cards)

| ID | Rule | Tag |
|---|---|---|
| J1 | The target takes one card from the deck and resolves it completely, as its drawer. Then, if not busted, the target's status becomes `stayed`. | [OFFICIAL] RB p10. "Completely, then stay": [SECONDARY] RulesPal |
| J2 | It cannot be avoided: nothing revealed by it can cancel the forced stay. | [OFFICIAL] RB p10, FAQ (for a revealed Discard) |
| J3 | The forced stay ignores U4 and U5. | Zero: see Z3. Empty line: [DECISION] |

### Flip Four (2 cards)

| ID | Rule | Tag |
|---|---|---|
| F1 | The target takes four cards, one at a time. Every type of card counts as one of the four. | [OFFICIAL] RB p10, p11 |
| F2 | Number cards go through the arrival procedure one by one. | [OFFICIAL] RB p11, FAQ |
| F3 | Stop at once if the target busts or gets the seven-card bonus. In both cases the set-aside cards are discarded without effect. | Bust: [OFFICIAL] RB p11, FAQ. Bonus: stopping is [OFFICIAL] RB p11; discarding is [DECISION], since the round is over |
| F4 | Action and Modifier cards revealed are set aside. After the last flip they are resolved in the order they were flipped, with the target as drawer. | Order: [OFFICIAL] RB p11, FAQ. Target as drawer: as in "Who chooses" |
| F5 | If one of these is another Flip Four or a Just One More, resolve it completely, including everything it reveals, before the next set-aside card of the outer Flip Four (last in, first out). | [DECISION] Q7 |
| F6 | An active target remains active afterwards, unless something made them stay or bust. | [DECISION], follows from the definition of active in RB p3 |

### Swap (2 cards)

| ID | Rule | Tag |
|---|---|---|
| W1 | Choose one card in the line of each of two **different** players in play. The drawer may be one of them, but does not have to be. Two cards of the same player cannot be swapped. | [OFFICIAL] RB p10 |
| W2 | Any Number or Modifier card can be chosen, and a Number may be swapped for a Modifier. | [SECONDARY] Geeky Hobbies, whose example trades a −6 for a number; RB p10 says any two cards |
| W3 | It is legal if at least two players in play have a card. A swap that changes nothing (a plain 10 for a plain 10) is legal. | First part follows from W1. No-effect swap: [DECISION] |
| W4 | Take both cards out of their lines first, then put each in its new line, then run arrival steps 2 to 4 for both players. So you can receive a 10 in exchange for your 10. | [DECISION]. That both players can bust: [OFFICIAL] FAQ |

The order between the two players in W4 never matters with one deck. The bonus by Swap requires a Number received for a Modifier, so the other player gets a Modifier, which cannot bust or wipe anyone. A wipe or bust on one side never changes the other side.

### Steal (2 cards)

| ID | Rule | Tag |
|---|---|---|
| X1 | The drawer picks a thief among the players in play (themselves, another active player, or a stayed one). The thief must take one Number or Modifier card from the line of **another** player in play. | Thief: [OFFICIAL] FAQ. Not from yourself: [SECONDARY] the FAQ example counts only the other player's card; German and French editions, according to RedesignInsert |
| X2 | A player can only be picked as thief if somebody else in play has a card. So if the drawer owns the only cards, another player must be the thief. If no player qualifies, A5 applies. | [SECONDARY] RulesPal (marked unconfirmed) |
| X3 | The card goes into the thief's line. A Number card goes through the arrival procedure. The status of the thief does not change, unless they bust. | [OFFICIAL] RB p9, p10, FAQ |

### Discard (2 cards)

| ID | Rule | Tag |
|---|---|---|
| C1 | Choose one Number or Modifier card in the line of any player in play, including your own, and put it on the discard pile. | [OFFICIAL] RB p10, FAQ |
| C2 | It is legal if any player in play has a card. If the only cards on the table are your own, you must discard one of them. | [OFFICIAL] FAQ (mandatory use), applied to this case |

## 9. Order of resolution

[DECISION] as a whole: this is our way to turn the tagged rules above into one algorithm. It adds no rules beyond them.

```
resolve(card, drawer):
  Number   -> arrival procedure in drawer's line
  Modifier -> drawer gives it to a legal player (M1, M2, M6)
  Action   -> drawer makes the choices of section 8, then perform it

perform JustOneMore(target):
  card = draw(); discard the Just One More
  if there is a card: resolve(card, target)              # no card: K5
  if target is not busted: target.status = stayed

perform FlipFour(target):
  aside = []
  repeat 4 times:
    card = draw(); if there is none: leave the loop       # K5
    if card is a Number: arrival procedure; if target busted: discard aside and the Flip Four; return
    else: aside.push(card)
  discard the Flip Four
  for card in aside, in order: resolve(card, target)
```

- `resolve` is recursive and finishes completely before the caller continues.
- The seven-card bonus aborts everything at any depth: no more flips, no more choices, all set-aside cards and the Action cards being resolved go to the discard pile, and scoring starts. [OFFICIAL] RB p5 for "ends immediately"; the rest [DECISION].
- "Everybody has stayed or busted" is only checked when nothing is left to resolve, after each dealt card and after each turn. During the deal, players who still wait for their card are active, so the deal goes on.
- A choice with exactly one legal option may be made automatically.
- An Action card reaches the discard pile when its last own flip was made (Just One More, Flip Four) or when its effect is done (Swap, Steal, Discard).

## 10. End of round and scoring

| ID | Rule | Tag |
|---|---|---|
| R1 | The round ends when no player is active. | [OFFICIAL] RB p5 |
| R2 | The round ends immediately when a player reaches the seven-card bonus. | [OFFICIAL] RB p4, p5 |
| R3 | In both cases every player in play scores their line as it lies, including players who were still active. Busted players score 0. | Busted 0: [OFFICIAL] RB p1. Others after R2: [SECONDARY] BGA |

Round score for a player in play, in this order:

1. Add the values of all Number cards.
2. If the player has ÷2, halve the sum and round down.
3. Subtract all minus Modifiers.
4. If the result is below 0, make it 0.
5. If the player holds the Zero and does not have the seven-card bonus, the result is 0.
6. If the player has the seven-card bonus, add 15.

```
s = sum(numbers); if half: s = floor(s / 2); s = max(0, s - sum(minuses))
if hasZero and not bonus: s = 0
if bonus: s += 15
```

Steps 1 to 4 and 6: [OFFICIAL] RB p6, p12. Step 5: [OFFICIAL] RB p8 (its place in the order is ours; it makes no difference). At most one player per round has the bonus. A bonus is never lower than 15, because the floor comes first.

The rulebook's own example gives 48, then 24, then 20, then 35 [RB p6].

## 11. Deck, end of game, Brutal mode

### Deck and discard pile

| ID | Rule | Tag |
|---|---|---|
| K1 | At the end of a round all cards from the table go to the discard pile. They are not shuffled back; the next round continues with the rest of the deck. | [OFFICIAL] RB p6 |
| K2 | When the deck has run out, shuffle the discard pile to make a new deck. This happens at the moment a card is needed and the deck is empty, not earlier. | Reshuffle: [OFFICIAL] RB p6. Moment: [DECISION] |
| K3 | Cards on the table are not shuffled in, including the face-down cards of busted players. The same applies to set-aside cards and an Action card that still has flips to make. | Lines: [OFFICIAL] RB p6. Rest: [DECISION] |
| K4 | Cards that left lines during the round (Unlucky 7, Discard) and used Action cards are in the discard pile and are shuffled in. | Action cards: [SECONDARY] RulesPal. Rest: [DECISION], literal reading of RB p6 |
| K5 | If a card is needed and both piles are empty, no card is drawn: a deal gives nothing; Just One More only makes the target stay; Flip Four ends its flips and resolves what was set aside. A player whose turn it is must then stay, despite U4 and U5. | [DECISION], a safety net. With one deck it cannot happen at a deal or at the start of a turn, because the ten Action cards are then always in one of the piles. Inside deeply nested flips it is possible in theory with very many players |

### End of game

| ID | Rule | Tag |
|---|---|---|
| E1 | After scoring a round, if any total is 200 or more, the highest total wins. The game never ends in the middle of a round. | [OFFICIAL] RB p7 |
| E2 | If two or more players share the highest total, nobody wins yet. All players, not only the tied ones, play another normal round. Totals are kept. Then check E1 again. | [SECONDARY] OFAQ for the original game; German and French editions of this game, according to RedesignInsert. The English rulebook is silent. Q8 |

### Brutal mode (optional, off by default)

The official variant. Everything else stays the same.

| ID | Rule | Tag |
|---|---|---|
| B1 | Round scores can be negative: skip step 4 of the scoring. | [OFFICIAL] RB p7 |
| B2 | Modifiers may be given to any player, also busted ones. This replaces M1, M2 and M6: even the only player in play may give it to a busted player, and it is never discarded for lack of a target. | First sentence: [OFFICIAL] RB p7. Rest: [DECISION] |
| B3 | The player with the seven-card bonus chooses: +15 for themselves, or −15 for one other player. | [OFFICIAL] RB p7 |
| B4 | The choice of B3 is made after everybody's round score is calculated and shown. The other player can be active, stayed or busted. The −15 is taken from their round score after all other steps, and also applies to a player who holds the Zero. The player with the bonus then gets no +15 but scores their line. | [DECISION] |
| B5 | A busted player scores 0 minus the minus Modifiers they received **after** busting. Modifiers from before the bust are out of play. ÷2 has no effect on a busted player. | [DECISION] Q9; most secondary sources differ |
| B6 | Modifiers in front of a busted player cannot be stolen, swapped or discarded. | [OFFICIAL] RB p9 (busted players are no targets; Brutal mode only changes this for Modifiers) |
| B7 | A player in play who holds the Zero without the bonus scores exactly 0, also if they have minus Modifiers. | [DECISION] Q10 |
| B8 | Totals can go below 0. E1 looks at current totals only, so a player can fall below 200 again during tie-break rounds; then the game goes on. | [DECISION] |

Round score in Brutal mode:

```
if busted:  s = -sum(minuses received after busting)
else:       s = sum(numbers); if half: s = floor(s / 2); s -= sum(minuses)
            if hasZero and not bonus: s = 0
bonus player chooses: own s += 15, or another player's s -= 15
```

## 12. Open questions

For each of these the official English text is silent or unclear. The default is what this spec and `rules.json` use.

| # | Question | What sources say | Our default | Effect on play |
|---|---|---|---|---|
| Q1 | Allow 2 players? | Box: 3+. The rules work with 2. | Minimum 3; engine must work with 2 | Decides whether two people can play |
| Q2 | Does a player get their dealt card if something already happened to them during the deal? | RB: every player gets a card. Silent on this case. Two fan projects (nicolas-bolle, burneikis) do the same as we do. A community FAQ for the original game is said to quote a publisher ruling that such a player may choose hit or stay instead (known only through kirakuiin/note; not checked). | Active: dealt one card, even if it may bust them. Stayed or busted: skipped | Rare |
| Q3 | May you stay with no cards in front of you? | Original rulebook: no. This edition: silent. Digital versions differ. | No, you must hit | Moderate; early in a round |
| Q4 | Do Lucky 13 and a plain 13 count as one or two of the seven cards? | RB p9 says both count, p4 asks for different numbers. Most secondary sources say two; two fan projects (2222-42, aditya-kurup) say one. | Two | Moderate |
| Q5 | Does an Unlucky 7 in a Flip Four also remove the cards set aside in that Flip Four? | RB p8 says all previous cards go first, but also defines that as cards in front of you. Four fan projects keep the set-aside cards (burneikis, nicolas-bolle, aditya-kurup, kirakuiin). | They are kept | Rare |
| Q6 | Who picks the cards for Swap and Discard, the drawer or a player the drawer gives the card to? | For the drawer: RB p10 wording, RulesPal, Geeky Hobbies. For a chosen receiver: BGA's general text on Action cards, two fan projects (2222-42, aditya-kurup), and the FAQ example, which covers Steal only. | Steal: thief picks. Swap and Discard: drawer picks | High; it changes the feel. A simpler option is that the drawer always picks and is always the thief, but this contradicts the FAQ |
| Q7 | Order when a Flip Four reveals another Flip Four | Silent. Players disagree, according to RulesPal. | Inner one completely first | Rare |
| Q8 | Tie at the top with 200 or more | English text silent. Original game: more rounds. | More rounds with all players | Rare |
| Q9 | Brutal: do Modifiers received before a bust still count? | RB p3 says cards of a busted player are out of play, but Brutal mode does not repeat it. RulesPal and three fan projects (burneikis, nicolas-bolle, 2222-42) count **all** of them. One (kirakuiin) counts only later ones; one (aditya-kurup) always scores 0. | No, only those received after it. This follows RB p3, against the majority of secondary sources | High in Brutal mode |
| Q10 | Brutal: does the Zero protect from minus Modifiers? | Silent. Fan projects conflict; most score exactly 0. | Yes, exactly 0 | Rare |

Not a rules question, but also for the user: the card names (Just One More, Flip Four, Unlucky 7, Lucky 13) are the original's. The IDs in `rules.json` are internal; the names shown to players can be changed freely if the game is to look less like the original.

## 13. Sources

Read on 2026-12-30.

| Code | Source | Type |
|---|---|---|
| RB | [Flip 7: With a Vengeance rulebook](https://cdn.shopify.com/s/files/1/0611/3958/3198/files/26_FLIP_7_VENGEANCE_RULES_C.pdf?v=1770853610), Ruleset Edition 1, © 2026 USAopoly. Pages are the printed numbers (PDF page minus 1). | Official |
| FAQ | [Publisher's FAQ for this edition](https://theop.games/pages/flip-7-wav-faqs) | Official |
| ORB | [Original Flip 7 rulebook](https://cdn.svc.asmodee.net/production-asmodeeca/uploads/2025/12/FLIP_7-RULES.pdf), Ruleset Edition 3.1, hosted by Asmodee Canada | Official for a different game |
| OFAQ | [Publisher's FAQ for the original game](https://theop.games/pages/flip-7-faqs) | Official for a different game |
| BGA | [Board Game Arena help page](https://en.doc.boardgamearena.com/Gamehelpflipsevenwithavengeance) | Secondary, licensed digital version |
| RulesPal | [RulesPal FAQ](https://rulespal.com/flip-7-with-a-vengeance/faq). Quotes BGG threads and labels how sure each answer is. | Secondary |
| Geeky Hobbies | [Rules explanation](https://www.geekyhobbies.com/flip-7-with-a-vengeance-rules/) | Secondary |
| RedesignInsert | [Quick guide](https://www.redesigninsert.com/en/blogs/kurzspielanleitungen/en-flip-7-voll-fies). Compares editions and lists what is not covered. | Secondary |
| OGR | [officialgamerules.org](https://officialgamerules.org/game-rules/flip-7-with-a-vengeance-rules/). Not official despite its name. | Secondary |
| Happy Piranha | [How to play](https://happypiranha.com/blogs/board-game-rules/how-to-play-flip-7-with-a-vengeance-board-game-rules-instructions) | Secondary |
| Dized | [FAQ for the original game](https://rules.dized.com/game/dPDRM857TU-BFRF7LzGE0g/faq) | Secondary, different game |
| Fan projects | Named by their GitHub owner in the text. Used only to see how others filled gaps: [2222-42/flip7_strategy](https://github.com/2222-42/flip7_strategy), [burneikis/flip7-discord](https://github.com/burneikis/flip7-discord), [nicolas-bolle/flip_seven_bots](https://github.com/nicolas-bolle/flip_seven_bots), [aditya-kurup/flip-7-with-a-vengeance](https://github.com/aditya-kurup/flip-7-with-a-vengeance), [kirakuiin/note](https://github.com/kirakuiin/note) | Secondary, no authority |

Limits of this research: BoardGameGeek refused automated access, so its threads are known only through RulesPal and one fan project. The German and French rulebooks were not read directly; statements about them come from RedesignInsert. The publisher's video was not watched.
