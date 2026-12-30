# UX lessons from Color Dice, applied to Double Trouble

Source: the 156 commits of `games/color-dice`, its `docs/ARCHITECTURE.md`, its e2e specs and the comments in its
code. Commit ids refer to that submodule. File paths are relative to `games/color-dice/apps/client/src` unless they
start with `server/` (= `apps/server/src`) or `e2e/`.

How to read the "Applies" column:

- **As is**: copy the behaviour (usually the code too).
- **Adapt**: the problem exists here, the solution looks different. The last column says how.
- **No**: specific to dice or score sheets.

Priorities: **P1** = the first version is not good without it. **P2** = do it soon. **P3** = nice to have.
Rules facts live in `RULES.md`; this file only talks about interface.

## The ten that matter most

1. The server decides everything and each player gets only what they may see.
2. One obvious main button. Your turn is loud, other people's turns are calm.
3. Animate the reveal, but never let animation block a tap for long, and never replay it after a reconnect.
4. Undo and confirmation only where they help. In a push-your-luck game a drawn card can't be undone, so protect
   against *double taps* instead.
5. Everything needed for a decision fits on a 360 px wide phone with no page scroll.
6. Say what happened in words, with a name and a reason ("Mia busted on a second 9"), and keep it in the log.
7. Plain `onClick` on real buttons. Clever touch handlers broke Safari.
8. A dropped connection must never lose a seat or freeze the table.
9. CPU players move at a readable pace, and never block chat or other messages.
10. Test on real sizes (360, 390, 844x390 landscape, 1280) with overflow and tap-target checks.

## 1. Game feel

| P | Improvement and the problem it solved | Where | Applies | In Double Trouble |
|---|---|---|---|---|
| P1 | Reveal pieces one at a time (0.4 s, later cut to 0.22 s). All at once was unreadable; 0.4 s became slow after a few games. | `044eb7d`, `308f7a8`, `d5bbe17`, `567922e` | Adapt | Each card flips in on its own; several cards from one effect are staggered. Keep one card under about half a second. |
| P1 | Results of a roll are gated until the dice land, with a 4 s fallback so a missed animation can't lock the game. | `screens/Game.tsx`, `game/useFx.ts` | Adapt | Buttons wait for the flip only for a moment; a timer always frees them. |
| P1 | A roll is animated once per (room, turn); after a rematch the key repeated and the dice never landed. | `e56912e` | Adapt | Key card animations by card id plus a per-game number, never by round alone. |
| P1 | No effects on resync: a reconnect replayed every sound. | `game/feedback.ts` (`isResync`) | As is | Diff two views; big gaps, first load and rematch are shown silently. |
| P1 | Sound and vibration per moment (turn, mark, penalty, win), with one mute switch. | `17fad59`, `fx/feedback.ts`, `fx/sound.ts`, `fx/haptics.ts` | Adapt | Moments: card, near miss, bust, stay, action card on you, seven-card bonus, your turn, round won, game won. |
| P2 | Suspense at the end: scores appear in steps, totals last, winner last. | `bda5387`, `5880013`, `3d61325`, `game/useReveal.ts` | Adapt | The suspense in this game is each draw. Keep round results short; save the show for the end of the game. |
| P2 | Random celebration (confetti, fireworks...) picked per game from a seed so everyone sees the same one. | `5880013`, `3d61325`, `fx/celebrate.ts` | As is | For the game winner. A small burst for the seven-card bonus. |
| P2 | Wobble plus "error" sound when you pick something illegal. | `9ce6acf` | Adapt | Shake the hand on a bust. |
| P3 | Holding Space shakes the dice. | `17fad59` | No | No shaking; a draw is one tap. |

## 2. Turn clarity

| P | Improvement and the problem it solved | Where | Applies | In Double Trouble |
|---|---|---|---|---|
| P1 | A turn banner: whose turn, what to do. People asked "is it me?" | `5b636da`, `e5157d6`, `components/TurnBanner.tsx` | Adapt | "Your turn: draw or stay?" / "Mia is deciding" / "Mia, choose who gets the card". |
| P1 | My turn is accent-filled and glowing, others' turns are calm. Both used to look the same. | `d6fff93`, `styles/flow.css` | As is | Same tokens. |
| P1 | One primary action, one label that says the consequence ("Pass (−5)"). | `e643447`, `ba45975`, `e5157d6` | Adapt | "Draw" and "Stay (+24)". The points you bank are on the button. |
| P1 | One-click pass; the confirm step was noise. | `e643447` | Adapt | Draw and Stay act at once. No confirm dialog on the normal path. |
| P1 | Stale commands are refused (the turn number is in the message) so a late double tap can't act twice. | `server/room-play-ops.ts` (`E_STALE_TURN`) | Adapt | Every action carries a decision number that changes with each decision. A second tap on Draw is dropped, not a second card. |
| P1 | Buttons show "Sent…" until the server replies and come back if it refuses. | `components/ActionBar.tsx`, `game/useStaging.ts` | As is | Same. |
| P2 | Idle nudge after 7 s on your move; it never takes a tap and stands down for modals, hidden tabs and lost connections. | `d6fff93`, `115c8b8`, `3c07d3a`, `components/IdleNudge.tsx` | Adapt | Thinking is part of the game: wait longer (12 s). |
| P2 | Popups that name who and why (penalty, locked row). | `e643447`, `9b5bb3c` | Adapt | Bust, action card played on someone, seven-card bonus: name, target, reason. |
| P2 | Coaching text and extra hints were removed again; they cluttered the screen. | `3b6c563` | As is | No tutorials on the board. Rules live in "How to play". |
| P2 | Tab title and favicon flash on your turn. | `610f48f`, `fx/tabAttention.ts`, `useDocumentTitle.ts` | As is | Same, own icon. |
| P2 | Undo only when something can be undone, and next to the action. | `98d07be`, `ba45975`, `3c07d3a` | No | A drawn card is public. No undo. |
| P2 | Visible risk information instead of advice. | `styles/scoring.css` guide, `3b6c563` | Adapt | Show cards left in the deck and the numbers that would bust you (they are on the table anyway). A bust percentage is a setting, off by default. |

## 3. Mobile and Safari

| P | Improvement and the problem it solved | Where | Applies | In Double Trouble |
|---|---|---|---|---|
| P1 | The play loop fits 360x640 without page scroll. | `3b1c7aa`, `1eccdd0`, `aa1fd8c`, `e2e/mobile.spec.ts` | As is | Your hand and the buttons are always visible; opponents may scroll inside their own area. |
| P1 | Plain `onClick` on `<button>`. A pointer-event workaround caused double picks and was reverted; the real bug was a document-level "click outside" handler. | `81b7ebb` → `ef33f42` → `fd317b5` | As is | No pointer handlers for actions, no global click-outside handler on the board. |
| P1 | `touch-action: manipulation`, no tap highlight, no selection, inputs ≥ 16 px (Safari zooms otherwise), 44 px targets. | `styles/app.css`, `9ce6acf` | As is | Copied with the base styles. |
| P1 | `100dvh` and safe-area insets; toolbars used to hide the buttons. | `styles/app.css`, `62a759e` | As is | Action bar pads by `env(safe-area-inset-bottom)`. |
| P1 | Short landscape (844x390) has its own two-column layout. | `c02bb5c` | Adapt | Hand and buttons left, table right. |
| P2 | Long names clip with an ellipsis everywhere and never widen the page. | `36f809d`, `659d046`, `e2e/profile.spec.ts` | As is | `.name-clip`, tested with 30-character names. |
| P2 | Sticky footers: Join, Rematch and Back stay reachable. | `1eccdd0`, `3b1c7aa` | As is | Join dialog, results. |
| P2 | The Back button on a phone doesn't throw you out of a game. | `c02bb5c`, `game/useBackGuard.ts` | As is | Same. |
| P2 | Screen stays awake during a game. | `fx/wakeLock.ts` | As is | Same. |
| P2 | Sound starts after the first tap (browsers block it before), haptics fall back on iOS. | `fx/sound.ts`, `fx/haptics.ts` | As is | Same. |
| P2 | Chat follows the on-screen keyboard (`visualViewport`). | `f8b10bd`, `components/ChatPanel.tsx` | As is | Same. |

## 4. Move log

| P | Improvement and the problem it solved | Where | Applies | In Double Trouble |
|---|---|---|---|---|
| P1 | A log of public moves in plain words for screen readers and as small graphics for the eye. | `e42ca3e`, `components/MoveLog.tsx` | Adapt | One line per event: avatar, name, small card. "Mia drew 9: bust". |
| P2 | One line per turn instead of one per event; the log had become a wall. | `3c07d3a` | Adapt | Group by round with a round header. |
| P2 | New lines scroll in only if you are at the bottom; typewriter speeds up with a backlog. | `c706c1b` | Adapt | Keep the scroll rule. Skip the typewriter: draws come too fast. |
| P2 | Turn summary popup. | `e5157d6`, `814fe96` | Adapt | Replaced by the end-of-round table. |

## 5. Opponents

| P | Improvement and the problem it solved | Where | Applies | In Double Trouble |
|---|---|---|---|---|
| P1 | The server never sends hidden information; "hidden" in CSS is not hidden. | `bb94384`, `f5c983c`, `server/views.ts` | Adapt | Hands are public here. The secret is the **deck order**: send only counts. |
| P1 | Compact opponent chips with status in words and shape, not colour only. | `T-FIX-12`, `components/OpponentChip.tsx` | Adapt | Opponents' cards matter here: show each row of cards, round points, total, and a status (playing, stayed, busted, away). |
| P1 | The active player stands out in the opponents' strip. | `components/OpponentStrip.tsx` | As is | Accent outline on the seat whose turn it is. |
| P2 | Avatars and unique colours tell people apart quickly. | `9a6535b`, `904ecee`, `01468b2` | As is | Same profiles. |
| P2 | "Left the game" is shown as such, not as "offline". | `5bca803` | As is | Same. |
| P1 | Choosing an opponent (new problem: Color Dice has no targeting). | none | New | Eligible seats become big buttons in a sheet with their cards and points; only legal targets are offered. |

## 6. Chat and reactions

| P | Improvement and the problem it solved | Where | Applies | In Double Trouble |
|---|---|---|---|---|
| P2 | Chat and cat GIF reactions, usable without leaving the board. | `e6501bb`, `0fd99d7`, `b6edad3`, `f8b10bd` | As is | Copied. |
| P2 | Toasts and floats never take a tap and never cover the action bar. | `36f809d`, `styles/chat.css` | As is | Copied. |
| P2 | Assets load under the game's base path (GIFs 404'd at `/color-dice/`). | `596d6a0` | As is | Everything uses `import.meta.env.BASE_URL`; here `/double-trouble/`. |
| P2 | Limits count characters the way people do, so emoji aren't cut in half. | `8aa11ff` | As is | Same. |
| P2 | Shortcuts stand down while you type. | `fx/keyboard.ts` | As is | Same. |
| P3 | Setting to hide other people's messages. | `settings.showChat` | As is | Same. |

## 7. Reconnect and away players

| P | Improvement and the problem it solved | Where | Applies | In Double Trouble |
|---|---|---|---|---|
| P1 | Automatic reconnect with backoff, at once when the tab becomes visible; the banner waits 1 s to avoid flicker. | `936430b`, `ws.ts`, `components/ConnectionBanner.tsx` | As is | Copied. |
| P1 | A seat survives reloads and can be taken back by name and password on another device. | `342070b`, `65a161c`, `screens/Reclaim.tsx` | As is | Copied. |
| P1 | Automatic pause that names who is missing, instead of a manual "mark as away" that nobody pressed. | `1a25730`, `server/pause.ts` | Adapt | An endless pause is bad with many players. Pause only when it is the missing player's decision, and after 60 s the server makes the safe choice for them. |
| P1 | Leaving mid-game is final and lets the others continue. | `4cd18a2`, `5bca803` | Adapt | A leaver stops taking part; the round goes on. |
| P2 | An open tab updates itself to a new version, with a loop guard, and not in the middle of a choice. | `15b19ae`, `ac65890`, `update.ts` | As is | Copied. |

## 8. Rooms, invites, setup

| P | Improvement and the problem it solved | Where | Applies | In Double Trouble |
|---|---|---|---|---|
| P1 | Invite link: type a name and sit down, no password. The key is in the URL fragment and removed at once. | `342070b`, `invite.ts`, `screens/InviteJoin.tsx` | As is | Copied. |
| P1 | Forms remember name, room name and player count. | `6b009de`, `remembered.ts` | As is | Own storage keys: both games share one origin. |
| P1 | A room starts by itself when full; the host can start early. | `cde904d` | Adapt | Keep, with a wider player range. |
| P2 | Quick create and setup shortcuts. | `f0360d5`, `c38f2cf`, `81baaa6` | Adapt | "Play against CPU" should be two taps. |
| P2 | Default 2 players: most games were two people. | `d549e9c` | Adapt | More players make this game better: default 4. |
| P2 | Inline field errors; 2 s lock after a wrong password; clear lockout banner. | `components/Field.tsx`, `screens/JoinDialog.tsx` | As is | Copied. |
| P3 | Roll-off for the first player. | `09bfd74`, `3fd2957` | No | Follow the starting rule in RULES.md. |

## 9. Settings, themes, languages

| P | Improvement and the problem it solved | Where | Applies | In Double Trouble |
|---|---|---|---|---|
| P2 | 19 themes with contrast checked by a test; dark follows the system on first visit. | `441c030`, `b7df4b5`, `62a759e`, `styles/contrast.ts` | As is | Copied. Cards keep their own light face in every theme. |
| P2 | Settings sync across tabs. | `651d568` | As is | Copied. |
| P1 | English, French, Spanish; other languages load on demand; a check fails on missing keys. | `cf38777`, `d398927`, `scripts/check-i18n.mjs` | As is | All new text in three languages from day one. |
| P1 | Text from the server was not translatable ("Pass", a CPU error). | seen in `server/room-play-ops.ts` | Avoid | The server sends codes and event types only. |
| P2 | Settings also hold invite, back to lobby, leave. | `81baaa6` | As is | Copied. |

## 10. Accessibility and keyboard

| P | Improvement and the problem it solved | Where | Applies | In Double Trouble |
|---|---|---|---|---|
| P1 | Dialogs trap focus, make the page inert, close on Esc and return focus. | `4f08707`, `dd01a73`, `fx/modal.ts` | As is | Also for the target chooser (not closable: a choice is required). |
| P1 | Never colour alone: patterns, symbols, words. | `4f08707`, `styles/tokens.css` | Adapt | Card kinds differ by symbol and shape as well as colour. |
| P1 | Live announcements of what happened, without revealing hidden results early. | `f5c983c`, `game/status.ts` | Adapt | One polite live region: "Mia drew 9 and busted". |
| P1 | Reduced motion (system or setting) switches animation off, not information. | `fx/motion.ts`, `styles/motion.css` | As is | Cards just appear. |
| P2 | Keys: Space for the main action, one letter for the other, shown under the buttons on desktop. | `437ea4f`, `9b5bb3c`, `039ccc6` | Adapt | **D** or Space = draw, **S** = stay, number keys choose a target. Settings moves from S to comma. |
| P1 | Holding a key must not repeat the action; Space on a focused button must not act twice. | `fx/keyboard.ts` | As is | Critical here: a held Space would draw until you bust. |

## 11. Results and rematch

| P | Improvement and the problem it solved | Where | Applies | In Double Trouble |
|---|---|---|---|---|
| P1 | Rematch with one tap, offer shown to the others, expires on its own. | `0fbeaae`, `1b9e8c9`, `1c753a7`, `components/RematchPopup.tsx` | As is | Copied; CPUs always accept. |
| P1 | Clear winner by name, ties shown as ties. | `3b6c563`, `efba129` | Adapt | What counts as a tie comes from RULES.md. |
| P2 | Win/tie/loss record, history on the device, transfer code. | `8156253`, `4f7b5fe`, `e929eaf` | As is | Own storage key; scores are bigger, so limits must allow them. |
| P1 | Score as an equation, so people see why. | `e350c89`, `styles/scoring.css` | Adapt | Between rounds: numbers, changes from modifier cards, bonus, round total, game total. |
| P1 | Between rounds (new problem: Color Dice has one long game). | none | New | A round table with progress to the target. It moves on when everyone taps Continue, or by itself after a short time. |

## 12. CPU players

| P | Improvement and the problem it solved | Where | Applies | In Double Trouble |
|---|---|---|---|---|
| P1 | CPUs move at a visible pace (650 ms per step). Instant moves were impossible to follow. | `9ce6acf`, `server/room-play-ops.ts` | Adapt | About 1 s per CPU decision. |
| P1 | That wait sat inside the room's queue, so chat and moves of people waited behind it. | same | Avoid | A timer outside the queue starts each CPU step. |
| P1 | A stuck CPU froze games; a watchdog and a safe fallback were added later. | `5545fef`, `039ccc6`, `9ce6acf` | As is | An alarm restarts CPU play after a server restart. If a decision fails: take the safe legal action. |
| P1 | CPUs use only what a player could see. | `7024a8f`, `server/views.ts` | As is | They may count cards that were shown, never look at the deck. |
| P2 | CPU names and avatars look like players, with a CPU badge. | `0d0ed40`, `935e916` | As is | One shared name list instead of three copies. |
| P2 | Add and remove CPUs in the waiting room and at creation. | `88acdc8`, `7df8698` | As is | Copied. |

## 13. Under the hood, but players notice

| P | Improvement and the problem it solved | Where | Applies | In Double Trouble |
|---|---|---|---|---|
| P1 | Small first download: settings, results, celebration load later; a budget check guards it. | `784d93e`, `b4acd8e` | As is | Same split. |
| P1 | Chat and names are rendered as text only. | `scripts/no-inner-html.mjs`, `e2e/xss.spec.ts` | As is | Same check. |
| P2 | Rate limits and password lockout with friendly text. | `0a6c02b`, `cb93938` | As is | Copied. |
| P2 | Scripted dice in tests made full-game tests possible. | `server/test-hooks.ts` | Adapt | A scripted deck, only when `ALLOW_TEST_HOOKS=1` on localhost. |
