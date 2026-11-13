# Implementation Plan: Kid-Friendly UI/UX Revamp

Order keeps the app compiling and playable after every step: pure logic and tokens first, then the dock (with one-tap direction and no confirmation), then drag, then header/controls/layout, then polish and verification. Pure modules are tested with Vitest (node environment). Components are checked with `npm run build`, `npm run lint`, `npm test` and by running the game. Log any engine/logic bug in `docs/ui-revamp-findings.md` as soon as it is noticed (Requirement 10); never fix it in `src/core/`.

- [x] 1. Pure logic foundations (no UI yet)
  - [x] 1.1 Extend `src/store/beltModel.ts` with `insertAt`, `moveToIndex`, `nextLevelId`; extend `beltModel.test.ts` (forward/backward/invalid moves, insert clamping, level chain `L1 -> L2 -> L3 -> L4 -> null`, `CUSTOM -> null`)
    - _Requirements: 2.3, 2.5, 7.6, 9.3_
  - [x] 1.2 Create `src/store/undoModel.ts` (`UndoEntry`, `captureBelt`/facing/patience capture, `coalesce`, `isExpired`) with `undoModel.test.ts`
    - _Requirements: 4.1, 4.2, 9.3_
  - [x] 1.3 Create `src/store/editorStore.ts` (selection, wobbleToken, caption, notice, undo) with `editorStore.test.ts`
    - _Requirements: 1.3, 2.1, 2.7, 4.2, 5.2, 9.3_
  - [x] 1.4 Create `src/ui/stickerStyle.ts` (exhaustive `Record<StickerType, StickerCategory>`) with a test that every `STICKER_TYPES` entry is covered
    - _Requirements: 3.3, 8.1_
  - [x] 1.5 Create `src/ui/drag/dragModel.ts` (`exceedsThreshold`, `nearestSlot`, `resolveDrop`) with `dragModel.test.ts` covering one row and a 3×2 grid, full and minimum belt
    - _Requirements: 2.3-2.5, 2.8, 2.9, 9.3_
  - [x] 1.6 Create `src/ui/popoverPlacement.ts` with `popoverPlacement.test.ts` (side order, keepClear, safe-area clamp, fallback)
    - _Requirements: 3.1, 6.4, 9.3_

- [x] 2. Design tokens and base styles
  - [x] 2.1 Rewrite the `:root` tokens in `src/index.css` and mirror them in `src/ui/tokens.ts` (colors, categories, radius, shadows, type scale, motion, `--touch` with `pointer: fine` override); keep old variable names working until components migrate, then remove them
    - _Requirements: 8.1-8.3_
  - [x] 2.2 Base touch rules: `index.html` viewport (`viewport-fit=cover`), `touch-action: manipulation` on `html`, `overscroll-behavior: none`, `user-select: none`/`-webkit-touch-callout: none` on interactive items, `gesturestart` guard in `main.tsx`, canvas `touch-action: none`, `100dvh`, safe-area padding, `prefers-reduced-motion` block skeleton
    - _Requirements: 6.2, 6.3, 6.4, 6.7, 8.5_
  - [x] 2.3 Check: `npm run build` and `npm run dev`; the existing UI still works with the new tokens
    - _Requirements: 9.4_

- [x] 3. Layout shell
  - [x] 3.1 Rework `AppLayout.tsx` and the layout CSS: header auto, arena flexible, dock as a side panel in landscape and a bottom panel in portrait, container-query belt sizing, inner scroll safety net
    - _Requirements: 6.4, 6.5_
  - [x] 3.2 Check at 1366×768, 1024×768, 768×1024 and 390×844 that the whole 8×8 board stays visible and nothing overlaps (note any size that could not be checked)
    - _Requirements: 6.5, 9.5_

- [x] 4. Dock: stable toybox, one-tap direction, no confirmation
  - [x] 4.1 Create `StickerCard.tsx` and rework `Toybox.tsx` (large cards by category, readable names, always visible, no hover dependence)
    - _Requirements: 3.1, 3.3, 5.1, 6.1_
  - [x] 4.2 Create `Slot.tsx` and rework `Belt.tsx` (category color, big direction badge, run-order number, next marker, searching state, selected/lifted look with check and grip, empty slots)
    - _Requirements: 1.2, 5.4, 8.4_
  - [x] 4.3 Create `DirectionPad.tsx` (3×3 cross, roving tabindex, arrow keys, `aria-pressed`, check dot)
    - _Requirements: 1.1, 6.8, 8.4, 9.1_
  - [x] 4.4 Create `SlotPopover.tsx` using `placePopover` (D-pad for directional stickers, Move left/right, Remove); non-modal; closes on Escape, second tap, empty-area tap
    - _Requirements: 1.1, 1.5, 2.7, 2.10, 3.1_
  - [x] 4.5 Create `Dock.tsx` replacing `StickerDock.tsx`: wire selection (`editorStore`), tap-select with wobble CSS, Toybox tap = append + select, edits applied at once through the existing store actions, Undo capture; delete `RestartWarning.tsx`, `SlotActions.tsx`
    - _Requirements: 1.1, 1.3, 1.6, 2.1, 2.2, 2.5, 4.1, 4.4, 4.5_
  - [x] 4.6 Create `UndoToast.tsx` (5 s, coalescing through `undoModel`, `role="status"`, does not cover belt/toybox/Play) and wire Undo to `setSpeciesBelt` / `setFacing` / `setPatience`
    - _Requirements: 4.2, 4.3, 9.1_
  - [x] 4.7 Create `Nudge.tsx` (notice > no-hammer nudge > description bubble, reserved height) and add long-press info (400 ms) on cards and slots
    - _Requirements: 3.6, 5.1-5.3, 2.9_
  - [x] 4.8 Check: play a level, edit the belt mid-match, change a Peek direction in one tap, Undo, Escape; `npm run build`, `npm test`
    - _Requirements: 1.1, 4.1, 4.2, 9.4_

- [x] 5. Sandbox panel
  - [x] 5.1 Create `SandboxPanel.tsx`: species tabs with tile counts, compact `DirectionPad` for start facing (via Undo path), patience stepper with sentence, tile-tap hint; remove `FacingSwitch.tsx`, `SpeciesSwitch.tsx`, `PatienceStepper.tsx`
    - _Requirements: 1.4, 3.4, 3.5_
  - [x] 5.2 Scene touch feedback: in `TileGrid.tsx` require `event.delta <= 10`, `animejs` pulse on accepted tap and shake plus notice on a rejected `placeStart`; keep JSX transforms static; check `src/scene/*.test.ts` still pass
    - _Requirements: 6.6, 6.7_

- [x] 6. Drag and drop
  - [x] 6.1 Create `useDrag.ts` (pointer capture, threshold, one-time measuring, ghost via ref transform, tap vs drag, click suppression, cancel/Escape/`pointercancel`) and `DragLayer.tsx` (ghost, drop highlight, trash zone shown only for slot drags)
    - _Requirements: 2.3, 2.4, 2.6, 2.8, 6.2_
  - [x] 6.2 Hook drags up: slot reorder (`moveToIndex`), toybox insert (`insertAt`), trash remove, "belt full / needs 2" notices with the shake animation, return animation on a bad drop
    - _Requirements: 2.3, 2.5, 2.8, 2.9, 2.11_
  - [x] 6.3 Check: mouse drag, keyboard alternatives still complete every action, reduced-motion path, no page scroll while dragging on touch emulation
    - _Requirements: 2.6, 2.10, 2.11, 9.2_

- [x] 7. Header, Levels sheet, controls, winner banner
  - [x] 7.1 Split the header into `LevelButton`, `RoundProgress`, `TerritoryBar`, `LockChip`; phone layout wraps to two rows
    - _Requirements: 7.2, 7.3_
  - [x] 7.2 Create `LevelsSheet.tsx` with native `<dialog>` (cards with description and the enemy belt emoji, current-level check, Sandbox card, backdrop/Close/Escape) and remove the `<select>`
    - _Requirements: 7.1, 9.1_
  - [x] 7.3 Rework `Controls.tsx`: large Play, Step, Speed with turtle/rabbit icon and `1×/2×/4×`, separated Reset
    - _Requirements: 7.4, 7.5_
  - [x] 7.4 Rework `WinnerBanner.tsx`: interactive card with "Play again" and "Next level" (player win on L1-L3 only)
    - _Requirements: 7.6_

- [x] 8. Visual polish and motion
  - [x] 8.1 Apply final component styles (buttons, slots, cards, toast, sheet), keyframes (wobble, pop, shake, next/search pulses, toast, sheet) and the full `prefers-reduced-motion` block; remove dead CSS and unused tokens
    - _Requirements: 8.1-8.6, 2.11, 2.12_
  - [x] 8.2 Contrast check script (temporary, deleted afterwards): ink on every category color, species colors, focus ring; adjust failing colors
    - _Requirements: 8.3_

- [x] 9. Verification and wrap-up
  - [x] 9.1 Run `npm run lint`, `npm run build`, `npm test`; fix failures; remove tests of deleted functions (e.g. `needsRestartWarning`) with a note
    - _Requirements: 9.4_
  - [x] 9.2 Manual pass: desktop mouse, keyboard only, touch emulation portrait and landscape, reduced motion; write what was and was not verified (real iPad is unverified unless available) in the task notes
    - _Requirements: 9.5_
  - [x] 9.3 Update `docs/ui-revamp-findings.md`, mark closed items, and update stale statements in older specs only where this revamp makes them wrong (`sticker-belt-ui` Requirements 1-2 now superseded); summarise the findings to the user
    - _Requirements: 10.1-10.3_

## Follow-up after the review rounds

- [x] 10. Live drag preview, instant drop, and regression guards
  - [x] 10.1 Stickers slide during a drag to show the result (previewLayout, esolveDropSticky); no slide after the drop; the direction badge pops only for a real change
  - [x] 10.2 Add src/ui/styleContract.test.ts for the bugs in design section 14; run the browser regression pass (34 checks, landscape, portrait, reduced motion) and keep the results in the notes below
    - _Browser regression pass: 34 of 34 checks passed (belt/Toybox on one row, dock height stable, popover clear of the header, badge not clipped, quick tap adds and a long hold does not, keyboard flow, Undo, drag preview and drop for reorder/insert/trash/cancel, wobble and reduced motion, sandbox panel visible, touch targets at least 56px, no console errors). Software-rendered Chrome with touch emulation; not a real iPad._

