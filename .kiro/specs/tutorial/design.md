# Design: Tutorial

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
| 2 | territory | "More tiles wins!" | Next |
| 3 | belt | "This is your plan. It goes in order." | Next |
| 4 | slot-1 | "Tap the eyes." | `slotSelected(1)` |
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
