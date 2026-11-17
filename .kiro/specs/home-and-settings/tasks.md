# Implementation Plan: Home and Settings

Order: pure foundations first (screen state, storage, reset, credits), then the shell that switches screens, then the home screen (the owner approves the look first), then the settings sheet, the header changes, and last the checks. After each step the game builds and plays. Do not edit `src/core/`. Do not change the camera without asking the owner.

Read first: `.kiro/specs/theme-foundation/requirements.md` (decision log D1-D27; if a spec and the log disagree, the log wins), the mobile-ui spec (the phone layout this builds on), and the open questions at the end of this spec's requirements. Stop and ask the owner when a decision is not covered; record answers as new D-numbers (next is D28).

Dependencies: mobile-ui should be done, or at least its phone bands built (task 2.2 there), before the phone checks here. The Sound section of the settings needs themed-audio's sound store; build everything else first and add that section when the store exists (task 4.4).

- [ ] 1. Foundations (pure and tested)
  - [ ] 1.1 Create `store/screenStore.ts` (`screen`, `goHome`, `goGame`; it never touches the game store) with `screenStore.test.ts`
    - _Requirements: 1.1, 1.6_
  - [ ] 1.2 Create `ui/shell/historySync.ts` (History API wiring with injectable `history` and `window`) with a fake-history test: home, game, Back; game, Home button, game, Back; Back on the home screen is left alone. Build it only if open question 2 is answered yes
    - _Requirements: 1.5, 1.6_
  - [ ] 1.3 Create `store/resetSavedData.ts` (clears every `chompchomp.` key from an injectable storage, never throws, touches nothing else) with `resetSavedData.test.ts`
    - _Requirements: 4.3-4.5_
  - [ ] 1.4 Create `store/settingsStore.ts` with `parseSettings` (version, validation, defaults) and tests, only if open question 4 (remember the last level) is answered yes; otherwise record that there is no new saved setting
    - _Requirements: 5.1, 5.3-5.5_
  - [ ] 1.5 Create `ui/settings/credits.ts` (`CREDITS`, `NOT_CREDITED`) with `credits.test.ts` that compares them with the `dependencies` in `package.json`
    - _Requirements: 4.1, 4.2_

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

- [ ] 6. Verification
  - [ ] 6.1 Scripted visual check of the home screen and the settings sheet at 360 x 640, 375 x 667, 390 x 844, 768 x 1024 and 1366 x 768 in both themes, plus the click-through (Play, Home, Play, Back; settings open and close; a theme change in the sheet)
    - _Requirements: 8.4_
  - [ ] 6.2 Real phone: the OnePlus 15 in Chrome: home, Play, Home, Back, the sheet, a reload; record the result or state it was not done
    - _Requirements: 7.5_
  - [ ] 6.3 Run `npm run build`, `npm run lint`, `npm test`; confirm `git diff --stat -- src/core` is empty
    - _Requirements: 8.1-8.3_
  - [ ] 6.4 Update `docs/assets-required.md` (logo, home mascots, home backdrop, with the code-drawn placeholders described), tick every task with a note, record decisions in the log, and tell the tutorial and campaign specs which reserved home buttons they add
    - _Requirements: 8.5, 2.8_
