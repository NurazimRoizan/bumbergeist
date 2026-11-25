# Implementation Plan: Darwin Game Shell

Order: slice A (tasks 1 to 3), D (task 4), B (task 5), C (task 6), then 7. Each slice ends in a state that can be merged and stops for the owner. Design: `design.md`. Requirements: `requirements.md`.

**Gates after every task:** `npm run build`, `npm run lint` (0 problems), `npm test` passing. Report the numbers. Browser checks after every slice.

**Stop and ask** if a task seems to need a change in `src/core/` or in saved data.

## Slice A: the shell, the HUD and the drawers

- [ ] 1. Shell
  - [ ] 1.1 `.darwin` as a grid of top bar, stage and tab bar; `min-height: 0` stage; only named panels scroll; `overscroll-behavior: contain`.
    - _Requirements: 1.1, 1.2, 1.3; Design: 3_
  - [ ] 1.2 Bottom tab bar below 1,000 px (icon, word, 56 px, current page marked by more than colour); area buttons in the top bar from 1,000 px (Q5); one-row top bar.
    - _Requirements: 2.1 to 2.5_
  - [ ] 1.3 The rail layout for phones held sideways (landscape, under 560 px tall): rail on the left with the tabs and the top bar's buttons, one area at a time, the tray beside the brain in Build.
    - _Requirements: 2.6; Design: 3_
  - [ ] 1.4 Fallback mode with `useShellFits()` (under 320 px tall or wide), switching on resize.
    - _Requirements: 1.4, 7.2_
  - [ ] 1.5 `darwin-layout.mjs`: report "the screen scrolls" (scrollHeight against clientHeight of `.darwin` and the document) at 320, 360, 768, 1,000 and 1,400 px portrait, at 740 x 360 and 930 x 430 (rail), and the fallback at 300 x 568, 568 x 300 and 400% zoom.
    - _Requirements: 1.5, 7.2, 8.2_

- [ ] 2. Drawers
  - [ ] 2.1 `BottomSheet` gets `placement: 'bottom' | 'side'` (bottom on phones, side from 1,000 px), max 85% of the stage, one open at a time, focus in and back, Escape, reduced motion.
    - _Requirements: 4.5, 7.3; Design: 4.3_
  - [ ] 2.2 Missions, Menu, Library, Setup, Guide and Batch use it.
    - _Requirements: 2.5; Design: 6_

- [ ] 3. Arena HUD
  - [ ] 3.1 The arena fits its box (`computeLayout` with the box's height, `minTile` 2); canvas the size of the box.
    - _Requirements: 3.1; Design: 4.1_
  - [ ] 3.2 Score bar with names and cells, and the Score drawer (per-side numbers, status sentence, Details as text).
    - _Requirements: 4.1, 4.4_
  - [ ] 3.3 Mission chip and the Mission drawer (goal, stars, hint, All missions, Leave); "Free game" chip.
    - _Requirements: 4.2_
  - [ ] 3.4 Control bar (main button, speed, Log, Graph, More, Zoom) and those drawers; the result as a drawer (Q6).
    - _Requirements: 4.3, 4.6_
  - [ ] 3.5 The tour as a bubble at the controls' new places.
    - _Requirements: 4.7_
  - [ ] 3.6 Update `darwin-smoke`, `darwin-game`, `darwin-a11y`, `darwin-sheets`; all gates. **Slice A checkpoint: stop and show the owner.**
    - _Requirements: 8.1 to 8.3_

## Slice D: readable text

- [ ] 4. Readability
  - [ ] 4.1 Tokens and base rules (`--read-size`, `--read-leading`, `--read-measure`, code 15 px and 1.6, editor `LINE_HEIGHT` 24).
    - _Requirements: 6.1 to 6.3, 6.9; Design: 7.1_
  - [ ] 4.2 Sort every `.darwin__hint` use into a sentence (16 px, ink) or `.darwin__meta` (short label); no grey sentences.
    - _Requirements: 6.1, 6.4_
  - [ ] 4.3 `.read-list` for the event log, advice, missions, Library, results and the Guide's lists; the new event log row (icon, grouped number with `data-t`, swatches).
    - _Requirements: 6.5, 6.6, 6.8; Design: 7.2_
  - [ ] 4.4 Rewrite the long texts of design 7.3 (workshop, shelf help, hints, results, tour), with More toggles; update the tests that quote them.
    - _Requirements: 6.7; Design: 7.3_
  - [ ] 4.5 The readability check in `darwin-a11y.mjs` (design 7.4); fix what it finds. **Slice D checkpoint: stop and show the owner.**
    - _Requirements: 6.10_

## Slice B: zoom and magnifier

- [ ] 5. Zoom
  - [ ] 5.1 Zoom level and pan in refs; `drawArena` through translate; slider, + and −, `+`, `-`, `0`; pan by drag, wheel, two fingers, and following the keyboard cursor. Pure helpers (clamp, view rectangle, cell under a point at a zoom) with tests.
    - _Requirements: 3.2, 3.4; Design: 4.1_
  - [ ] 5.2 Overview map when zoomed (every 4th frame), tap to move.
    - _Requirements: 3.2_
  - [ ] 5.3 Magnifier: mouse hover (toggle, on by default under 8 px tiles), touch hold, keyboard `M`; address and owner label; no React state per pointer move.
    - _Requirements: 3.3, 3.4; Design: 4.2_
  - [ ] 5.4 Draw-time numbers in `darwin-smoke` (2,000 and 10,000 cells, zoomed, magnifier on) within the current budget. **Slice B checkpoint.**
    - _Requirements: 3.5, 7.4_

## Slice C: the Build workbench

- [ ] 6. Workbench
  - [ ] 6.1 Header row (creature, name, undo, redo, Hide, Play it, Test, Code); brain panel that scrolls; status line with size and tips.
    - _Requirements: 5.1, 5.4, 5.5; Design: 5_
  - [ ] 6.2 The tray (one sideways row on phones with an edge fade, two rows on wide screens), the "next block goes inside" line.
    - _Requirements: 5.2, 5.3_
  - [ ] 6.3 Drawers: Test, Code (with Edit as code and the mode switch), Advice, Study.
    - _Requirements: 5.5_
  - [ ] 6.4 Update `darwin-workshop.mjs`; all gates. **Slice C checkpoint.**
    - _Requirements: 8.1, 8.2_

- [ ] 7. Close
  - [ ] 7.1 Size budget (raise once if needed, with the reason), `docs/darwin-1961.md`, decision log entries, final run of every check.
    - _Requirements: 7.4, 8.4_
