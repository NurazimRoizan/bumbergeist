# Implementation Plan: Tutorial

Order: prove the lesson with the engine first (pure and tested), then the state machine, then the overlay (the owner approves the look and the wording before the rest is wired), then the entry points and the checks. After each step the game builds and plays; nothing changes for a player until the entry points are wired in task 5. Do not edit `src/core/`. Do not change the camera without asking the owner.

Read first: `.kiro/specs/theme-foundation/requirements.md` (decision log D1-D27; if a spec and the log disagree, the log wins), the mobile-ui and home-and-settings specs, and the open questions at the end of this spec's requirements. Stop and ask the owner when a decision is not covered; record answers as new D-numbers (next is D28, or later if the other specs used it).

Dependencies: home-and-settings (the home screen's reserved How to play slot, the saved-data reset) and mobile-ui (the phone bands the anchors live in) should exist before tasks 5 and 6. Tasks 1 to 4 can be built earlier on the current layout.

- [ ] 1. The lesson itself (pure, no UI)
  - [ ] 1.1 Create `src/tutorial/tutorialScript.ts` (types, the nine draft steps, `TourAnchor` and `Signal` types, placeholders) with a script lint test: at most 9 steps, text at most 8 words, every anchor in the known list, every step's signal reachable from the previous step
    - _Requirements: 2.1, 2.4, 2.5, 4.3_
  - [ ] 1.2 Find the starting facing and the Level 1 critter positions by running the engine in a throwaway script, then write `tutorialBelts.ts` (`START_BELT`, `FIXED_BELT`) and note the reasoning in the file
    - _Requirements: 4.1_
  - [ ] 1.3 Create `tutorialBelts.test.ts`: both belts through `buildMatch` and the pure step function against the Level 1 opponent; the starting belt does not win and its first Bonk fizzles; the fixed belt spots, bonks and wins within the round limit
    - _Requirements: 4.2, 4.4_
  - [ ] 1.4 Create `signals.ts` (`signalsFrom(snapshot)`) with `signals.test.ts`
    - _Requirements: 5.2, 5.4_

- [ ] 2. State machine and storage
  - [ ] 2.1 Create `tutorialReducer.ts` with `tutorialReducer.test.ts`: a full run by signals, skipping at each step, remembered early signals, a stuck step reaching hint 1 and hint 2, an unexpected signal returning to a sensible step, restart. **Show the owner the final script wording and step order (text only, with the pictures named) and get approval**, and ask open questions 2, 3, 4 and 5 if they are not answered yet
    - _Requirements: 2.2, 2.3, 3.2-3.4, 5.1, 5.4_
  - [ ] 2.2 Create `tutorialStorage.ts` (parse, validate, safe read and write of `chompchomp.tutorial`) with tests
    - _Requirements: 1.4, 1.5_
  - [ ] 2.3 Create `tutorialStore.ts` and `watch.ts` (subscriptions from the game and editor stores into reducer events; one 250 ms interval for the stuck timer while running; the assist actions through existing store actions); `startTutorial()` and `endTutorial()` with saving and restoring the belt and opponent
    - _Requirements: 1.6, 3.3, 3.6, 5.3, 5.5, 8.1, 8.2_
  - [ ] 2.4 Check without UI: drive the store from a test with a fake game store (or the real one in node) through the whole script, and through a skip that restores the belt
    - _Requirements: 3.4, 8.2_

- [ ] 3. Anchors and placement
  - [ ] 3.1 Add `data-tour` attributes to the existing elements (territory bar, arena, belt, each slot, the editor's direction control and Done, the sticker cards, Play, the lock chip); no behavior change; confirm the existing tests still pass
    - _Requirements: 2.6, 6.2_
  - [ ] 3.2 Create `placement.ts` (`spotlightRect`, `placeBubble`, `insideSafeArea`) with `placement.test.ts`: bubble never overlaps the anchor, stays in the safe area, prefers below then above, falls back to centered
    - _Requirements: 6.1, 6.3_

- [ ] 4. Coach overlay
  - [ ] 4.1 Create `CoachOverlay.tsx` and `Guide.tsx`: spotlight (box-shadow dim), blocker strips (strict mode), hand, bubble with picture, text, Next, Skip, the stuck hint pulse; follows the anchor on resize and layout shifts; a polite live region; focus handling. **Show the owner screenshots of steps 2, 5, 7 and 8 at 360 x 640 and 1366 x 768 in both themes. STOP and wait for approval of the look**
    - _Requirements: 3.1, 3.2, 6.1-6.7, 7.1-7.5_
  - [ ] 4.2 Calm motion with anime.js on refs (bubble rise, spotlight easing, hand bob), none under reduced motion
    - _Requirements: 6.5, 7.5_
  - [ ] 4.3 Read-aloud button, only if open question 1 is accepted: pure availability helper with test, speak and cancel on step change, skip and unmount
    - _Requirements: 7.6_
  - [ ] 4.4 Check: the browser script runs the whole tutorial by real taps in both themes at both sizes, then again waiting for the assists, with a screenshot per step
    - _Requirements: 3.3, 10.4_

- [ ] 5. Entry points and integration
  - [ ] 5.1 Home screen: the How to play button in the reserved slot, calling `startTutorial()`; the first Play starts the tutorial when the status is `none` (if open question 2 is accepted)
    - _Requirements: 1.1, 1.2_
  - [ ] 5.2 Wire Skip, Escape, leaving the game screen (ends as skipped, restores the belt) and Reset saved data (returns to `none`)
    - _Requirements: 1.3, 1.6, 8.4_
  - [ ] 5.3 Optional, only if open question 5 is accepted: first-use tips for the six other stickers (once each, 4 seconds, any tap closes), remembered in `tips`
    - _Requirements: 9.1-9.3_
  - [ ] 5.4 Expose `startTutorial()` and the status for the campaign spec and note it in that spec's requirements
    - _Requirements: 8.5_
  - [ ] 5.5 Check: a fresh profile (cleared storage) goes Play, tutorial, win, Home, Play with no tutorial; How to play replays; Skip leaves the belt as it was; Back during the tutorial
    - _Requirements: 1.1-1.6, 8.1, 8.2_

- [ ] 6. Verification
  - [ ] 6.1 Run the scripted browser run (requirement 10.4) and keep the screenshots; check the theme names ("Ghosts" and "Ducks") appear in the right theme; switch the theme in the middle of a step and confirm the overlay follows
    - _Requirements: 2.4, 6.4, 10.4_
  - [ ] 6.2 Real phone: the OnePlus 15 in Chrome; then the child test with a young child if one is available (open question 6); record the results, or state they were not done
    - _Requirements: 10.5_
  - [ ] 6.3 Run `npm run build`, `npm run lint`, `npm test`; confirm `git diff --stat -- src/core` is empty
    - _Requirements: 10.1-10.3_
  - [ ] 6.4 Update `docs/assets-required.md` (guide figure, hand pointer, step pictures, with the placeholders described), tick every task with a note, and record the decisions in the log
    - _Requirements: 10.6_
