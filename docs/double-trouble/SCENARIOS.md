# Double Trouble: test scenarios

Each scenario can become one unit test. Rule IDs refer to [RULES.md](RULES.md); card IDs in code are in [rules.json](rules.json).

Conventions:

- Players A, B, C, D sit clockwise in this order. Unless stated otherwise, there are three players (A, B, C), C is the dealer, everybody is `active`, Brutal mode is off, and it is A's turn after the deal.
- `A: 5, 9, −4` is A's line. `7` and `13` are plain cards; `U7` is the Unlucky 7, `L13` the Lucky 13, `0` the Zero.
- "Deck: x, y" lists the next cards, first one first.
- "Q" marks scenarios that depend on one of our defaults. Change them if the user decides otherwise.

## Deck, deal and turns

**S01 Deck.** Given `rules.json`. When the deck is built. Then it has 108 cards: 92 Number cards (89 plain, 3 special), 6 Modifiers, 10 Actions; seven cards of rank 7, thirteen of rank 13, one of rank 0. (section 3)

**S02 Deal order.** Given a new round, deck: 5, 9, 12. When the deal runs. Then A: 5, B: 9, C: 12, and A has the first turn. (D3, U1)

**S03 Modifier in the deal.** Given a new round, deck: −6, 9, 12. When A is dealt −6 and gives it to C. Then C: −6 before being dealt anything; the deal continues with B: 9 and C: −6, 12. A's line is empty and A gets no replacement card. (D4, M1)

**S04 Nothing to target in the deal.** Given a new round, deck: Steal, 9, 12. When A is dealt Steal. Then nobody has a card, so Steal is discarded without effect and B is dealt 9. The same is true for Swap and Discard. (A5)

**S05 Swap needs two lines.** Given a new round, deck: 5, Swap, 12. When B is dealt Swap. Then only A has a card, so Swap is discarded without effect. (W3, A5)

**S06 Forced to discard your own card.** Given a new round, deck: 5, Flip Four, 10, Discard, 11, 12, 9. When A is dealt 5, B is dealt Flip Four and plays it on B, who flips 10, Discard, 11, 12. Then Discard is resolved after the fourth flip; B may choose A's 5 or one of B's own cards, but may not decline. C is then dealt 9. (F4, C1, A4)

**S07 Just One More before your deal. Q2** Given a new round, deck: Just One More, 8, 4. When A is dealt Just One More and plays it on B. Then B flips 8 and is stayed. The deal skips B, and C is dealt 4. (D5, J1)

**S08 Flip Four before your deal. Q2** Given a new round, deck: Flip Four, 8, 4, 2, 11, 8, 6. When A plays Flip Four on B. Then B: 8, 4, 2, 11 and is still active. The deal reaches B, who is dealt 8 and busts. C is dealt 6. (D6, N1)

**S09 Turn passes from the player who hit.** Given A: 5, B: 9, C: 12, deck: Flip Four, 1, 2, 3, 4. When A hits and plays Flip Four on C. Then C: 12, 1, 2, 3, 4, and B is next, not A. (U3)

**S10 Last active player.** Given A: 5 active, B stayed, C busted. When A hits and gets 6. Then A is asked again. When A stays, the round ends. (U3, R1)

**S11 Empty line cannot stay. Q3** Given A has an empty line and it is A's turn. Then only hit is offered. With only −6 in the line, stay is allowed. (U5)

**S12 Dealer rotates.** Given C was the dealer. When the round ends and nobody has won. Then A is the dealer and B is dealt the first card. Cards left in the deck are not reshuffled. (D7, K1)

## Busting and special numbers

**S13 Plain bust.** Given A: 5, 9, −4, deck: 9. When A hits. Then A is busted; 5, 9, 9, −4 are face down in front of A and not in the discard pile; A scores 0. (N1, N3)

**S14 Modifiers cannot bust.** Given A: 5, −4. When A receives −2. Then A is not busted. (N4)

**S15 Unlucky 7 on a 7.** Given A: 7, 10, −8, deck: U7. When A hits. Then A: U7, not busted; 7, 10 and −8 are discarded. (S1)

**S16 A 7 on the Unlucky 7.** Given A: U7, deck: 7. When A hits. Then A busts. (S2)

**S17 Unlucky 7 with six cards.** Given A: 1, 2, 3, 4, 5, 6, deck: U7. When A hits. Then A: U7. There is no bonus and the round goes on. (S1)

**S18 Unlucky 7 removes the Zero.** Given A: 0, 12, deck: U7. When A hits. Then A: U7. On A's next turn A may stay and would score 7. (S1, U4)

**S19 Lucky 13 first.** Given A: L13, deck: 13. When A hits. Then A: L13, 13, not busted, currently worth 26. (L1)

**S20 Lucky 13 second.** Given A: 13, deck: L13. When A hits. Then A: 13, L13, not busted. (L2)

**S21 Third 13.** Given A: L13, 13, deck: 13. When A hits. Then A busts. (L1)

**S22 The Zero must hit.** Given A: 0, 11 and it is A's turn. Then only hit is offered. (U4)

**S23 The Zero is discarded.** Given A: 0, 11, B's turn, deck: Discard. When B hits and discards A's 0. Then A: 11, and A may stay on the next turn. (C1, U4)

**S24 Both 13s count. Q4** Given A: L13, 13, 1, 2, 3, 4, deck: 5. When A hits. Then A has seven Number cards, the round ends, and A scores 26 + 15 + 15 = 56. (N6)

## Just One More

**S25 Zero and Just One More.** Given B: 0, 12, A plays Just One More on B, deck after it: 5. Then B: 0, 12, 5 and is stayed. At the end of the round B scores 0. (Z3, Z1)

**S26 It reveals a Discard.** Given A: 5, B: 9, C: 12, A plays Just One More on B, next card: Discard. Then B chooses any card of A, B or C to discard. The Just One More itself cannot be chosen. Then B is stayed, even if B's line is now empty. (J1, J2, J3)

**S27 It reveals a Flip Four.** Given A plays Just One More on B, next card: Flip Four. When B plays it on C. Then C takes four cards and resolves all of them; after that B is stayed. When B instead plays it on B, B takes four cards, resolves them and is then stayed, if not busted. (J1, F5)

**S28 On a stayed player.** Given B: 9, 10, stayed, A plays Just One More on B, next card: 9. Then B busts and scores 0. If the next card is 3, B is still stayed, with 9, 10, 3. (A2, A8)

## Flip Four

**S29 Bust discards set-aside cards.** Given B: 4, A plays Flip Four on B, deck: Discard, −6, 4. Then B busts at the third card, there is no fourth flip, and Discard and −6 go to the discard pile without effect. B cannot use Discard to prevent the bust. (F3)

**S30 Set-aside cards in order.** Given A: 1, B: 9, C: 2, A plays Flip Four on B, deck: Steal, 3, −10, 6. When all four are flipped. Then B's line is 9, 3, 6 and first Steal is resolved, then −10, both with B as drawer. (F4)

**S31 Bonus stops everything.** Given B: 1, 2, 3, 4, 5, A plays Flip Four on B, deck: Swap, 6, 8. Then B has seven Number cards after the third flip. The round ends; Swap has no effect and the fourth card stays in the deck. B scores 29 + 15 = 44. (F3, R2)

**S32 Unlucky 7 in the middle. Q5** Given B: 7, 12, A plays Flip Four on B, deck: 3, −4, U7, 10. Then 7, 12 and 3 are discarded at the third flip and the flips go on: B: U7, 10. −4 was set aside, so it was not discarded; B now gives it to a player. (S4, F4)

**S33 Bust while resolving set-aside cards.** Given A: 2, B: 5, C: 1, A plays Flip Four on B, deck: Just One More, 6, Steal, 8, 6. When B has 5, 6, 8 and plays the Just One More on B. Then B flips 6 and busts. Steal is still resolved: B picks the thief, who must be in play and is therefore A or C. If B picks A, A must take C's 1. (A9, X1)

**S34 Nested Flip Four. Q7** Given A: 1, B: 12, C: 2, A plays Flip Four on B, deck: Flip Four, −2, 3, 6, 9, −8, 10, 11. When B has 12, 3, 6 and plays the second Flip Four on C. Then C flips 9, −8, 10, 11 and gives away −8 first. Only then does B give away −2. (F5)

**S35 On a stayed player.** Given A: 1, C: 2, B: 5, stayed, A plays Flip Four on B, deck: 6, Steal, 8, 9. Then B has 5, 6, 8, 9, picks the thief for Steal, and is still stayed. If B picks B, B takes 1 or 2. (A8)

**S36 Bonus by a stayed player.** Given B: 1, 2, 3, 4, 5, 6, stayed, A plays Flip Four on B, deck: 8. Then B gets the bonus, the round ends at once and B scores 29 + 15 = 44. (N8, F3)

## Swap

**S37 Double bust.** Given A: 10, 11, B: 10, 11, C hits and gets Swap. When C swaps A's 10 with B's 11. Then A has 11, 11 and B has 10, 10: both bust. C is not affected. (W1, W4, N2)

**S38 Same rank out and in.** Given A: 10, 4, B: 10, 5, A has Swap. When A's 10 is swapped with B's 10. Then nobody busts and the lines look the same. (W3, W4)

**S39 Swapping the Unlucky 7.** Given A: 7, 3, −2, B: U7, 9, A has Swap. When A's 3 is swapped with B's U7. Then A: U7 (7 and −2 discarded, no bust) and B: 9, 3. When instead A's 7 is swapped with B's U7, A: U7 (3 and −2 discarded) and B: 9, 7, no bust. (S3, W4)

**S40 Swap breaks a pair of 13s.** Given A: L13, 13, B: 13, 2, C has Swap. When A's L13 is swapped with B's 13. Then A has two plain 13s and busts; B: 2, L13. (L3)

**S41 Bonus by Swap.** Given A: 1, 2, 3, 4, 5, 6, −8, B: 9, A has Swap. When A's −8 is swapped with B's 9. Then A has seven Number cards, the round ends, and A scores 30 + 15 = 45. B: −8 scores 0. (N7, W2, W4)

**S42 Illegal choices.** Given A: 5, 6, B: 9, C busted. Then these are refused: A's 5 with A's 6, anything of C, a set-aside card, an Action card. (W1, A2, A7)

## Steal

**S43 Forcing somebody to steal.** Given a new round, A: 13, B: 13, C is dealt Steal. When C picks A as thief. Then A must take B's 13, because it is the only card in another line, and busts. (X1, A4)

**S44 Who can be thief.** Given A: 5, B and C in play with empty lines, A has Steal. Then A cannot be the thief; A must pick B or C, who then takes the 5. (X2)

**S45 Stealing a minus card.** Given A: 5, B: 6, −10, C: 8, A has Steal. When A picks C and C takes −10. Then B: 6 and C: 8, −10. (M5)

**S46 Bonus by Steal.** Given A: 1, 2, 3, 4, 5, 6, B: 12, A has Steal and picks A, who takes 12. Then the round ends and A scores 33 + 15 = 48. (N7)

**S47 Stealing the Zero from an active player.** Given A: 0, 9, active, B: 12, stayed, C has Steal and picks B, who takes A's 0. Then A: 9 and may stay again; B: 12, 0 is still stayed and scores 0. (Z4, U4, X3)

**S48 Only one player in play.** Given B and C busted, A: 5 hits and gets Steal or Swap. Then it is discarded without effect. With Discard, A must discard the 5; A's line is empty, and A must hit on the next turn. (A5, C2, U5)

## Modifiers

**S49 Last player keeps the Modifier.** Given B and C busted, A: 12 hits and gets ÷2. Then A must keep it. (M2)

**S50 A stayed player is a legal target.** Given B: 12, 11, stayed, A hits and gets −10. When A gives it to B. Then B: 12, 11, −10 and is worth 13. (M1, T1)

## Scoring

**S51 Rulebook example.** Given 3, 11, 5, 7, 10, 8, 4, ÷2, −4 with the bonus. Then 48, 24, 20, 35. The score is 35. (section 10)

**S52 Rounding.** Given 12, 9, 4, ÷2, −2. Then 25, 12, 10. The score is 10. (section 10)

**S53 Floor before the bonus.** Given 0, 1, 2, 3, 4, 5, 6, ÷2, −10, −8 with the bonus. Then 21, 10, −8, floor 0, plus 15. The score is 15. (section 10, Z1)

**S54 Zero without the bonus.** Given 0, 12, 11, 10. The score is 0. (Z1)

**S55 Floor.** Given 5, −10. The score is 0. With only −6 in the line the score is 0. (section 10)

**S56 Round ended by a bonus.** Given A gets the bonus with 1, 2, 3, 4, 5, 6, 8; B: 12, 9, −4, active; C: 0, 13, stayed; D: busted. Then A scores 29 + 15 = 44, B 17, C 0, D 0. (R2, R3)

## Deck running out

**S57 Reshuffle in the middle of a round.** Given the deck is empty, A: 5, 9, B busted with 12, 12 face down, and a discard pile. When A hits. Then only the discard pile is shuffled into a new deck and A gets its first card. A's cards and B's face-down cards stay where they are. (K2, K3)

**S58 Reshuffle in the middle of a Flip Four.** Given one card in the deck, A plays Flip Four on B, who flips −6. Then the discard pile is shuffled for the second flip. Neither −6 (set aside) nor the Flip Four is in the new deck. (K3)

**S59 Both piles empty.** (Artificial state; it cannot occur with the standard deck, see K5.) Given the deck and the discard pile are empty and A: 0, 5 has the turn. Then A cannot hit and becomes stayed, despite the Zero. (K5)

## End of the game

**S60 Highest total wins.** Given totals A 190, B 185, C 100. When the round gives A 12, B 30, C 0. Then totals are A 202, B 215, C 100 and B wins. (E1)

**S61 Exactly 200.** Given A reaches exactly 200 and nobody has more or the same. Then A wins. (E1)

**S62 Tie. Q8** Given totals A 205, B 205, C 199 after a round. Then nobody wins and all three play another round. If the totals are then A 205, B 217, C 230, C wins. (E2)

## Brutal mode

**S63 Negative round.** Given B: 5, −10. The round score is −5. (B1)

**S64 Minus card for a busted player. Q9** Given B busted with 9, 9, −4 face down. When A gives B −10. Then B's round score is −10, not −14. If B gets ÷2 as well, it is still −10. (B2, B5)

**S65 The last player in play may give it away.** Given B and C busted, A hits and gets −8. Then A may give it to A, B or C. (B2)

**S66 Zero with minus cards. Q10** Given B: 0, 12, −10 in play without the bonus. The round score is 0. (B7)

**S67 Attack instead of bonus.** Given A gets the bonus with 1, 2, 3, 4, 5, 6, 8 and B: 7. When A chooses −15 for B. Then A scores 29 and B scores 7 − 15 = −8. B's total can go below 0. (B3, B4, B8)

**S68 Attack on the Zero.** Given B: 0, 12, stayed. When A has the bonus and chooses −15 for B. Then B scores −15. (B4, B7)

**S69 Attack prevents a win.** Given totals before the round A 100, B 195, C 50. A gets the bonus with 1, 2, 3, 4, 5, 6, 8, B: 8 stayed, C busted without minus cards. When A chooses +15. Then totals are A 144, B 203, C 50, and B wins. When A chooses −15 for B instead, totals are A 129, B 188, C 50, and another round is played. (B3, B4, E1)
