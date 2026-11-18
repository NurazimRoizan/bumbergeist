# Implementation Plan: Home and Settings

Order: pure foundations first (screen state, storage, reset, credits, the light level table), then the shell that switches screens, then the home screen (the owner approves the look first), then the settings sheet, the header changes, the loading UI, the light level, and last the checks. After each step the game builds and plays. Do not edit `src/core/`. Do not change the camera without asking the owner.

Read first: `.kiro/specs/theme-foundation/requirements.md` (decision log D1-D43; if a spec and the log disagree, the log wins), the mobile-ui spec (the phone layout this builds on), and the open questions at the end of this spec's requirements. Stop and ask the owner when a decision is not covered; record answers as new D-numbers (next is D44).

Dependencies: mobile-ui should be done, or at least its phone bands built (task 2.2 there), before the phone checks here. The Sound section of the settings needs themed-audio's sound store; build everything else first and add that section when the store exists (task 4.4).

- [ ] 1. Foundations (pure and tested)
  - [ ] 1.1 Create `store/screenStore.ts` (`screen`, `goHome`, `goGame`; it never touches the game store) with `screenStore.test.ts`
    - _Requirements: 1.1, 1.6_
  - [ ] 1.2 Create `ui/shell/historySync.ts` (History API wiring with injectable `history` and `window`) with a fake-history test: home, game, Back; game, Home button, game, Back; Back on the home screen is left alone. Build it only if open question 2 is answered yes
    - _Requirements: 1.5, 1.6_
  - [ ] 1.3 Create `store/resetSavedData.ts` (clears every `chompchomp.` key from an injectable storage, never throws, touches nothing else) with `resetSavedData.test.ts`
    - _Requirements: 4.3-4.5_
  - [ ] 1.4 Create `store/settingsStore.ts` with `parseSettings` (version, per-field validation, defaults) and tests. It always holds `lightLevel` (requirement 9) and holds `lastLevel` only if open question 4 (remember the last level) is answered yes
    - _Requirements: 5.1, 5.3-5.5, 9.4_
  - [ ] 1.5 Create `ui/settings/credits.ts` (`CREDITS`, `NOT_CREDITED`) with `credits.test.ts` that compares them with the `dependencies` in `package.json`
    - _Requirements: 4.1, 4.2_
  - [ ] 1.6 Create `store/lightLevel.ts` (`LightLevel`, `LIGHT_LEVELS`, `LIGHT_LEVEL_SCALE`, `parseLightLevel`) with `lightLevel.test.ts` (Normal is 1, Dim below it, Bright above it and at most 1.5, unknown input becomes Normal)
    - _Requirements: 9.2, 9.4, 9.5, 9.8_
  - [ ] 1.7 Create `ui/loading/loadingModel.ts` (pure state machine: wait about 300 ms before showing, stay at least about 600 ms, fail after about 20 s or on `fail()`; the time is passed in) with `loadingModel.test.ts` using a fake clock
    - _Requirements: 8.5, 8.6_

- [ ] 2. Shell
  - [ ] 2.1 Create `ui/shell/AppShell.tsx` and make `App` render it: both screens in the tree, the game screen mounted on first use, hidden and `inert` while the home screen is up; the canvas `frameloop="never"` while hidden; add the `screen` reason to the suspend mechanism of the idle loops, the particles and the candle flames; pause playback on `goHome()`. Measure the memory and the return time; if holding the canvas is too costly, unmount it instead and note why
    - _Requirements: 1.2-1.4, 1.7_
  - [ ] 2.2 Wire `historySync` into the shell (if 1.2 was built) and the focus move to the new screen's heading or main button
    - _Requirements: 1.5, 1.7_
  - [ ] 2.3 Check: Play, Home, Play keeps the same board, belt, selection and undo; a running match is paused after Home; nothing animates or draws on the home screen (read the suspend counters); Back returns home
    - _Requirements: 1.3, 1.4, 1.5_

- [ ] 3. Home screen
  - [ ] 3.1 Create `HomeScreen.tsx` and `Mascot.tsx` (reuse the winner figures), the themed backdrop and atmosphere, the name in the display font, Play, Levels, Sandbox, Settings and the theme toggle, and the reserved row for later buttons (hidden). **Show the owner screenshots at 360 x 640 and 390 x 844 and at 1366 x 768 in both themes. STOP and wait for approval of the look** (and for the answers to open questions 3, 7 and 9)
    - _Requirements: 2.1-2.8, 7.1_
  - [ ] 3.2 Wire the buttons: Play to `goGame()` on the current level; Levels opens the existing sheet and then `goGame()`; Sandbox selects the sandbox and `goGame()`; the first tap counts as the audio unlock gesture (a note for themed-audio's wiring)
    - _Requirements: 2.2-2.4, 2.9_
  - [ ] 3.3 Calm entrance with anime.js on refs (rise, fade, a slow bob on the mascot), none under reduced motion
    - _Requirements: 7.3_
  - [ ] 3.4 Check: fits 360 x 640 without scrolling; both themes; keyboard and screen-reader pass (heading, button names, focus order)
    - _Requirements: 2.5, 7.1, 7.2_

- [ ] 4. Settings sheet
  - [ ] 4.1 Create `SettingsSheet.tsx` (native dialog, bottom sheet on phones, card elsewhere, inner scroll, close button) and the sections list, opened from the home screen and from the game header; opening it on the game screen pauses the match
    - _Requirements: 3.1, 3.2, 3.6, 3.7_
  - [ ] 4.2 Look section: two radio buttons that call the theme store (the scene transition runs as usual)
    - _Requirements: 3.3_
  - [ ] 4.3 Motion, About (name, version, credits list) and Saved data sections, with the hold-to-confirm Reset (a hook with a fake-timer test) and the first-launch state after a reset
    - _Requirements: 3.5, 4.1, 4.3, 4.4_
  - [ ] 4.4 Sound section: effects on/off, three volume steps, music on/off, using themed-audio's sound store; do this when that store exists (until then the section is not rendered)
    - _Requirements: 3.4_
  - [ ] 4.5 Check: every control applies at once and survives a reload; Escape and the close button work; focus returns to the opener; 360 x 640 and 130% text size scroll inside the sheet only
    - _Requirements: 3.6, 3.8_

- [ ] 5. Header integration
  - [ ] 5.1 Add the Home and Settings buttons to the game header; on the phone layout remove the theme and sound toggles from the header (they live in the sheet); keep both on wider layouts (if open question 5 is answered as recommended)
    - _Requirements: 6.1-6.5_
  - [ ] 5.2 Check: the phone header still fits its budget; Home pauses and returns; names for screen readers are unchanged
    - _Requirements: 6.2, 6.3, 6.5_

- [ ] 6. Loading UI
  - [ ] 6.1 Put the splash in `index.html` (mascot SVG, name, dots, "Getting ready...", CSS in the head, a few lines of script to pick the theme colors with a try/catch) and `ui/loading/Splash.ts` with a test that compares the splash colors in `index.html` with the palettes of both themes
    - _Requirements: 8.1, 8.2, 8.8_
  - [ ] 6.2 Create `LoadingScreen.tsx` (the same picture, `role="status"`, the failure message and Try again, still under reduced motion). **Show the owner screenshots at 360 x 640 and 1366 x 768 in both themes: the splash, "Getting ready...", "Getting the board ready..." and the failure message. STOP and wait for approval of the look** (and for the answers to open questions 10 and 15)
    - _Requirements: 8.2, 8.6, 8.7_
  - [ ] 6.3 Wire app start: keep the loading screen until the font has loaded (3 s limit) and the home screen is mounted, then fade out in 250 ms (none under reduced motion); apply the 300 ms and 600 ms rules from `loadingModel`
    - _Requirements: 8.3, 8.5_
  - [ ] 6.4 Wire the first game entry: a ready callback after the canvas's first frame and the theme textures, a WebGL check and an error boundary around the game screen that call `fail()`; the loading screen covers the game screen until then and never again after that
    - _Requirements: 8.4, 8.6, 8.9_
  - [ ] 6.5 Measure on a throttled profile (CPU 4x, slow 4G): time to the splash, to the home screen and to the first board frame, and the script size; record the numbers in the note and decide, with the owner if it is close, whether to split the game screen with `React.lazy` (open question 14)
    - _Requirements: 8.10_
  - [ ] 6.6 Check: a fast load never shows the loading screen; a slow one shows it for at least 600 ms; no WebGL (simulate it) shows the failure message and Try again reloads; reduced motion is still; focus is never trapped; the first tap still unlocks audio
    - _Requirements: 8.5-8.7, 8.9_

- [ ] 7. Ambient light level
  - [ ] 7.1 Add `setLightScale(scale, { animate })` to `stageController` and multiply the ambient and hemisphere targets in `fillTarget` (so `begin`, `apply` and `snapTo` all include it), with tests on a fake set of lights: Normal gives today's numbers, Dim and Bright scale only those two, and a theme change started during a light tween ends at `theme value x scale`
    - _Requirements: 9.2, 9.3, 9.8_
  - [ ] 7.2 Wire the saved level: an effect in the shell subscribes to `settingsStore.lightLevel` and calls `getStageController()?.setLightScale(...)`; the saved level is applied when the controller registers, so there is no flash of Normal; instant under reduced motion
    - _Requirements: 9.3, 9.4_
  - [ ] 7.3 Look at Dim and Bright first: **screenshots of the board at the three steps at 360 x 640 in both themes (the controller driven from a script, no settings UI yet). STOP and wait for the owner's approval of the look and of the numbers in `LIGHT_LEVEL_SCALE`** (and for the answers to open questions 11, 12 and 16)
    - _Requirements: 9.2, 9.5_
  - [ ] 7.4 Add the Light control to the Look section (three radio buttons with icons and words, the live preview swatch, applies at once, saved), after 4.2 exists
    - _Requirements: 9.1, 9.3, 9.4, 9.6_
  - [ ] 7.5 Check: Normal looks the same as before (compare the screenshots with HEAD); the choice survives a reload and a theme switch and is cleared by Reset saved data; a theme change in the middle of a light change ends right; the contrast tests and the style contract still pass
    - _Requirements: 9.2-9.5, 9.7_
- [ ] 8. Verification
  - [ ] 8.1 Scripted visual check of the home screen and the settings sheet at 360 x 640, 375 x 667, 390 x 844, 768 x 1024 and 1366 x 768 in both themes, plus the click-through (Play, Home, Play, Back; settings open and close; a theme change in the sheet), the loading screens and the board at the three light levels
    - _Requirements: 10.4_
  - [ ] 8.2 Real phone: the OnePlus 15 in Chrome: home, Play, Home, Back, the sheet, a reload; record the result or state it was not done
    - _Requirements: 7.5_
  - [ ] 8.3 Run `npm run build`, `npm run lint`, `npm test`; confirm `git diff --stat -- src/core` is empty
    - _Requirements: 10.1-10.3_
  - [ ] 8.4 Update `docs/assets-required.md` (logo, home mascots, home backdrop, the loading mascot, with the code-drawn placeholders described), tick every task with a note, record decisions in the log, and tell the tutorial and campaign specs which reserved home buttons they add
    - _Requirements: 10.5, 2.8_
