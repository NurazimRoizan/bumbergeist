# Design: Tutorial

> **Update (D60-D62):** the tutorial is a course of lessons (requirement 11). Sections 1 to 12 describe lesson 1 and the shared machinery as first written; **section 13 overrides them** where they disagree (the 'tray', `editor-done`, `editorClosed` and `directionChanged` are gone; the script has 8 steps; guidance is strict and also blocks Home and Settings; one lesson is one script).

## 1. Current state

- Nothing teaches the game. Teaching text today: one tooltip per sticker (`src/core/stickers.ts`, shown by `Nudge` when a sticker is touched), a hint when the belt has no hammer (`Dock.tsx`), and the opponent descriptions in the levels sheet.
- The stores a tutorial can watch: `useGameStore` (match state `sim`, `playback`, `published` effect, `opponentId`, belt setters such as `setSpeciesBelt`), `editorStore` (`selection`, `captionType`, `notice`, undo), `screenStore` (home-and-settings), `themeStore`.
- The lock ("spotted") state is in the simulation (`species[x].lockedTargetCritterId`) and shown by the lock chip and the head badge.
- Level 1 (Sleepyhead) is a passive opponent with no hammer, which makes it a safe, predictable first match.
- The default belt `DEFAULT_PLAYER_BELT` and the Level 1 preset are in `src/core` and are not changed.

## 2. Shape of the solution

```
src/tutorial/tutorialScript.ts     steps as data: id, anchor, text, picture, waitFor, hints
src/tutorial/tutorialBelts.ts      START_BELT, FIXED_BELT (data)
src/tutorial/tutorialReducer.ts    pure state machine (+ test)
src/tutorial/signals.ts            pure: snapshot of stores -> signals (+ test)
src/tutorial/tutorialStore.ts      small Zustand store: reducer state + start/skip/restart
src/tutorial/tutorialStorage.ts    status in chompchomp.tutorial, safe wrapper (+ test)
src/tutorial/watch.ts              thin: store subscriptions -> reducer events, one timer for stuck hints
src/tutorial/placement.ts          pure: spotlight rect, bubble placement, safe area (+ test)
src/tutorial/CoachOverlay.tsx      draws spotlight, hand, bubble, guide
src/tutorial/Guide.tsx             wraps the winner figures as the speaker
src/tutorial/tutorialBelts.test.ts runs both belts through the engine
```

A new folder `src/tutorial/` keeps it self-contained (it may import `src/core`, `src/store`, `src/ui` pieces; none of those import it, except the anchors and the home button wiring).

## 3. Script format

```ts
interface TutorialStep {
  id: string;
  /** Name of the data-tour attribute to spotlight, or 'none' for a centered message. */
  anchor: TourAnchor;
  /** At most 8 words. Placeholders: {mine} and {theirs} become the species names. */
  text: string;
  /** What the picture in the bubble shows. */
  picture: 'territory' | 'belt' | 'peek' | 'bonk' | 'play' | 'lock' | 'win';
  /** How the step ends: a tap on Next, or a signal. */
  waitFor: 'next' | Signal;
  /** Optional: what to do for the child after 20 s. */
  assist?: Assist;
}
```

Anchors are `data-tour="..."` attributes added to existing elements (no behavior change): `territory`, `arena`, `belt`, `slot-1`, `editor-direction`, `editor-done`, `card-peek`, `card-bonk`, `play`, `lock-chip`. The mobile-ui bands and the wider layouts use the same attributes, so one script serves both.

### Draft script (to be tuned in task 2.1 with the owner)

| # | Anchor | Text | Waits for |
| --- | --- | --- | --- |
| 1 | none | "Help the {mine} win!" (the guide waves) | Next |
| 2 | `territory` | "More tiles wins!" | Next |
| 3 | `belt` | "This is your plan. It goes in order." | Next |
| 4 | `slot-1` | "Tap the eyes." | `slotSelected(1)` |
| 5 | editor-direction | "Point them at {theirs}." | `directionChanged` |
| 6 | editor-done | "Tap the green check." | `editorClosed` |
| 7 | play | "Press Play and watch!" | `playbackStarted` |
| 8 | lock-chip | "Spotted! Now the hammer!" | `matchFinished` |
| 9 | none | "You won!" (uses the winner banner) | Next (ends) |

Step 8 waits through the whole match (about 20 s at 1x). The bubble shows once, then fades to a small corner reminder so it does not cover the action; the spotlight stays on the lock chip until the lock appears, then on the board.

## 4. The two belts (and the proof)

`START_BELT` is the player's belt when the tutorial begins: for example Peek turned **away** from the enemy, then Mega Bonk. The Peek finds nothing, the Bonk fizzles (the existing "?" and "Nothing to bonk" feedback), and the child sees why the plan needs fixing. `FIXED_BELT` is the same belt with the Peek direction changed to the right one. The concrete directions depend on where the Level 1 critters start; task 1.3 finds them by running the engine in a script and fixes them in `tutorialBelts.ts`.

`tutorialBelts.test.ts` builds a match with `buildMatch(belt, 'L1', ...)` from `src/core`, runs it to the end with the pure step function and asserts what requirement 4.2 says. It runs in Vitest's node environment with no browser. Because it uses the real engine, it fails when a rule or preset change breaks the lesson.

## 5. State machine

```ts
type TutorialState =
  | { status: 'idle' }
  | { status: 'running'; step: number; sinceMs: number; hint: 0 | 1 | 2 }
  | { status: 'done' }
  | { status: 'skipped' };

type TutorialEvent =
  | { type: 'start' }
  | { type: 'signal'; signal: Signal }
  | { type: 'next' }
  | { type: 'tick'; dtMs: number }   // the stuck timer
  | { type: 'skip' }
  | { type: 'restart' };
```

- `signal` advances when it equals the current step's `waitFor`. Earlier signals are remembered for a step that comes after them (for example the belt already changed), so it can pass at once.
- `tick` raises `hint` to 1 at 8 s (pulse and repeat) and 2 at 20 s (the assist runs: select the slot, set the direction, or press Play for the child). Any signal resets the timer.
- A `signal` that belongs to an earlier step (for example the editor closed again) sends the step back to that step only if it is still reachable; otherwise it is ignored.
- `signalsFrom(snapshot)` is pure: `{ selection, beltKeyPlayer, playback, lockedTarget, winner, opponentId }` in, a set of signals out (`slotSelected(n)`, `directionChanged`, `editorClosed`, `playbackStarted`, `locked`, `matchFinished`, `won`).

The store layer adds one 250 ms interval while `running` (cleared on pause, done and skip) to send `tick`s; it does not run in the render loop. The assist actions call the same store actions a tap would (`select`, `setDirectionAt`, `play`), so the stores cannot tell the difference.

## 6. Overlay

`CoachOverlay` renders into a portal at the end of `body`:

- **Spotlight:** one absolutely positioned box over the anchor's rectangle (plus 8 px padding) with a very large `box-shadow` spread (`0 0 0 100vmax` in a translucent palette color), which dims everything else with one element and no clip-path. Taps outside the box are caught by four invisible blocker strips around it (or one full-screen blocker with `pointer-events: none` on the box), so the anchor stays tappable and everything else is blocked (strict mode); in soft mode the blockers are omitted.
- **Hand:** an inline-SVG pointing hand placed on the box edge, a slow 2 px bob (anime.js on a ref).
- **Bubble:** the guide figure (small) plus a rounded bubble with the picture and the text, placed by `placeBubble(anchorRect, bubbleSize, viewport, safe)`: below the anchor if there is room, else above, else centered; clamped to the safe area; never overlapping the anchor.
- **Following the anchor:** a `ResizeObserver` on the anchor and a `resize`/`orientationchange` listener recompute the rectangle (throttled with `requestAnimationFrame`); when the anchor does not exist yet (the tray is switching to the editor), the overlay waits one frame at a time for up to 500 ms, then falls back to the centered message.
- **Skip:** a 48 px button at a corner outside any spotlight, label "Skip", always reachable.
- **Accessibility:** `role="dialog"`, `aria-label="How to play"`, `aria-modal="false"` (the anchor must stay usable), a polite live region for the text, focus moved to the anchor's control or Next.
- **Motion:** the bubble rises 12 px and fades in over 250 ms; the spotlight box eases to its next rectangle over 250 ms; reduced motion: instant, static hand.

`placement.ts` holds the pure parts: `spotlightRect(anchor, padding, viewport)`, `placeBubble(...)`, `insideSafeArea(...)`; all tested with plain numbers.

## 7. Read-aloud (if accepted)

A small speaker button on the bubble calls `speechSynthesis.speak()` with the step text; the text is data, so it is the same string the live region gets. It is off until tapped, cancels on step change, skip and unmount, and does nothing (button hidden) when `speechSynthesis` or a voice is missing. A pure helper decides whether read-aloud is available, tested with a fake.

## 8. Storage

`chompchomp.tutorial`: `{ version: 1, status: 'none' | 'skipped' | 'done', tips: string[] }` (the `tips` list holds sticker ids whose first-use tip was shown, only if requirement 9 is accepted). Read once at startup, written on skip and done, validated by a pure parser that falls back to `none`.

## 9. Start and end

- **Start:** `startTutorial()` saves the current belt and opponent (to restore on skip), selects Level 1, sets `START_BELT`, resets the match, goes to the game screen if not there, and sends `start`.
- **End (done):** keep `FIXED_BELT`; status `done`.
- **End (skipped):** restore the saved belt and opponent; status `skipped`.
- **How to play** (home screen) calls `startTutorial()`; it works even when the status is `done`.

## 10. Phones

The overlay depends only on the anchors' rectangles, so it follows the mobile-ui bands. Notes for that layout: step 4 to 6 happen in the belt strip and tray (the tray swaps to the slot editor); the bubble for them sits over the arena, which the editor never covers; step 7 spotlights the Play button in the control bar and puts the bubble above it; step 8 sits over the arena's top edge so the board stays visible.

## 11. Testing

- Pure: the reducer paths, `signalsFrom`, `placement`, the parser, the script lint (text length, anchors, reachable steps), `tutorialBelts` against the engine.
- Scripted browser run: start the tutorial, perform each signal with real taps (and, for a separate run, wait for the assists to fire), screenshot every step at 360 x 640 and 1366 x 768 in both themes.
- The child test (owner) and the OnePlus 15.

## 12. Risks

| Risk | Mitigation |
| --- | --- |
| The lesson breaks when a rule changes | tests run both belts through the real engine |
| The overlay mispositions on a moving layout | anchors are re-read on resize, observer and one-frame retries; falls back to a centered message |
| A child gets stuck on a step | hints at 8 s, an automatic assist at 20 s, Skip always visible |
| Strict blocking frustrates an adult | Skip, and Escape on desktop; soft mode is a one-line switch if the owner prefers it |
| The match speed makes step 8 long | the tutorial can start the match at 2x if needed (a design tweak, decided in 2.1 with the owner) |

## 13. Update after the owner's answers (D60-D62)

### 13.1 Lesson 1 script, re-mapped to the picker panel (D60)

| # | Anchor | Text (draft) | Waits for |
| --- | --- | --- | --- |
| 1 | none | "Help the {mine} win!" (the guide waves) | Next |
| 2 | `territory` | "More tiles wins! Or bonk them all!" | Next |
| 3 | `belt` | "Your plan runs in order, then again!" | Next |
| 4 | `slot-1` | "Tap the Peek!" | `slotSelected:1` |
| 5 | `direction` | "Make the Peek look down!" (wrong way: "Not that way. Look down!") | `beltFixed` |
| 6 | `play` | "Press Play and watch!" | `playbackStarted` |
| 7 | `lock-chip` | "Watch! It looks, then bonks." | `matchFinished` |
| 8 | none | "Knocked out! You win!" (the winner banner) | Next (ends the lesson) |

- Phones: tapping a filled directional slot opens the cross in the picker panel by itself (`directionOpen`), and one tap on the cross closes it. There is no Done step. Wide layouts: the slot popover opens and its direction pad is the anchor; it closes when the player presses Play (the Dock closes a selection on a tap elsewhere).
- `beltFixed` is true when the player belt equals the lesson's fixed belt, so pointing the Peek the wrong way (or tapping the cross without a change) does not pass. A wrong direction repeats the hint ("Not that way. Try another!").
- Anchors: `territory`, `arena`, `belt`, `slot-1`, `direction`, `play`, `lock-chip`. Later lessons add `slot-2` to `slot-6` and `card-<sticker>` (sticker cards in the picker panel or the Toybox). `direction` and `card-*` only exist while the panel, popover or Toybox shows, so the overlay waits for them (one frame at a time, up to 500 ms, then a centered message).
- Signals: `slotSelected(n)`, `beltFixed`, `playbackStarted`, `locked`, `matchFinished`, `won`. `signalsFrom(snapshot)` compares the player belt key with the lesson's fixed belt key.

### 13.2 Lessons as data

```ts
interface TutorialLesson {
  id: string;                      // 'spot-and-bonk'
  name: string;                    // theme-neutral
  goal: string;                    // "Knock them out!" / "Get more tiles!"
  teaches: readonly StickerType[]; // new stickers (at most 2)
  match: LessonMatch;              // data: enemy belt, head and facing, patience, maxRounds (D67; never a preset)
  startBelt: readonly BeltEntry[];
  fixedBelt: readonly BeltEntry[];
  steps: readonly TutorialStep[];
}
```

- `src/tutorial/lessons.ts` lists the lessons in order; the reducer state gains `lessonId`. `tutorialScript.ts` holds lesson 1's steps (task 1.1); later lessons add their own step lists.
- `tutorialBelts.test.ts` runs every lesson's start and fixed belts against its own opponent (requirement 4, per lesson), and a course test asserts every sticker type is taught and both kinds of win appear (requirement 11.2).
- The start belt of a lesson fails in a way the lesson explains; the fixed belt is what the child reaches. Some lessons need a belt the child builds more than one slot of; their scripts may add steps for the picker (tap +, tap a card) and the `card-*` anchors.
- Lesson opponents are not presets and `src/core` is not edited. Recommended (open question 9): the game store gains one opponent kind, `'LESSON'`, built with the same rebuild the sandbox uses (`createInitialState(playerBelt, enemyBelt, maxRounds, facing, heads, patience)`); the Levels sheet and `trackLastLevel` ignore it. The campaign spec plans `'CAMPAIGN'` the same way and can share the code.

### 13.2b What is built (task 1.2 and 1.3)

- `lessonMatch.ts`: `LessonMatch` (the opponent and match settings as data), `buildLessonState` (the same `createInitialState` call the sandbox uses) and `runLesson` (plays a whole match with the pure engine and returns the events, winner and reason). The engine reports no end step for a win, so the reason is read off the board: a species with no tiles was knocked out, otherwise the round limit decided it.
- `tutorialBelts.ts`: `LESSON_PLANS` (the five lessons: opponent, start belt, fixed belt, what the start belt does wrong, how the fixed belt wins) and `START_BELT` / `FIXED_BELT` for lesson 1. The reasoning is in the comments.
- `tutorialBelts.test.ts` (36 tests): every sticker taught once, at most two per lesson, both kinds of win; per lesson, deterministic, the start belt does not win and fails in the stated way, the fixed belt wins quickly inside the round limit, a knockout is preceded by a spot; lessons 1 and 3 win with exactly one direction; lessons 2, 4 and 5 add one sticker at the end and no other sticker would win. The test caught a real weakness: with a 3-tile enemy in lesson 2 a Clone Egg also won (on tiles), so the enemy was made 6 tiles long.

### 13.3 Start, end and the shell

- **First Play (task 5.1):** `HomeScreen.play()` asks `firstPlay.ts` (a pure function of the saved progress and the URL switch `?tutorial=on|off`, D68) and calls `startTutorial()` before `goGame()` when it says so. The daily-puzzle spec can change that one function. The stores exist before the game screen mounts, so this is safe. The overlay does not draw until the board loading screen (`boardLoading`) is gone and the anchor exists; step 1 and the last step have no anchor but still wait for the board.
- **Leaving (requirement 1.6):** `watch.ts` subscribes to `screenStore`; when the screen becomes `home` while a lesson runs, it ends the course as skipped. That covers the header Home button and a confirmed browser Back (D45). Cancelling the Back question does not change the screen, so nothing happens.
- **Strict mode (D61):** a full-screen blocker with a hole over the anchor catches taps, the header's Home and Settings included. The blockers stop the native `pointerdown` before it reaches the document, because `Dock` closes the selection on any tap outside the belt and panel and would otherwise remove step 5's anchor. Skip and Escape stay live. The browser Back question still works (it is the system's gesture).
- **Reset saved data:** `ResetDeps` gains `tutorial: { reset(): void }`, called FIRST (before `game.selectOpponent('L1')`), so the watcher does not see that change. It sets every lesson to not done and stops the watchers WITHOUT restoring the saved belt (a restore would undo the reset). The key is `chompchomp.tutorial`.
- **What a skip restores:** the snapshot taken when the course starts holds the player belt, `opponentId`, the sandbox enemy belt, facings, start heads, patience, and `lastLevel` from `settingsStore`. `trackLastLevel` saves L1 as soon as lesson 1 starts, and it ignores CUSTOM, so after a skip back to the sandbox `lastLevel` would stay L1; the tutorial therefore sets `lastLevel` back explicitly after restoring the opponent. At the start it also clears the editor state (selection, picker, direction cross, caption, Undo toast).
- **Sounds:** the assist actions go through the store (the Dock's handlers are private to the component and play `uiTap` themselves), so the tutorial plays its own sound AFTER the edit, since an edit restarts the match and cancels pending sounds. The first tap anywhere still unlocks audio (`audio/wiring.ts`).

### 13.4 Storage

`chompchomp.tutorial`: `{ version: 1, lessons: { [lessonId]: 'done' | 'skipped' } }` (no tips, D69), parsed by a pure function that drops unknown ids and falls back to no lessons. A skip never replaces a `done`. "Seen" for the first-Play rule means lesson 1 is `done` or `skipped`.

### 13.5 Course flow (open question 10, recommended)

The first Play runs lesson 1. Its last step shows the winner banner and a "Next lesson" button. How to play (home) opens a small `BottomSheet` listing the lessons with a tick on those done; any can be started at any time. Skip ends the course for now.

### 13.6 Added risks

| Risk | Mitigation |
| --- | --- |
| The course is long for a 5-year-old | each lesson has at most 9 steps and takes about 1 to 2 minutes; lesson 1 only on the first Play; child test (question 6) |
| Lesson opponents drift from the rules | the per-lesson engine tests fail when a rule or sticker changes |
| The `'LESSON'` kind leaks into presets or the sandbox | a new branch only; existing store tests must pass unchanged; the Levels sheet and `trackLastLevel` ignore it |
| Overlap with the campaign | the campaign spec is told (requirement 11.9) and may fold the lessons in as chapter 0 |