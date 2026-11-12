# Implementation Plan: Sticker Belt & Toybox UI

Order is chosen so each step is testable on its own; tasks 1-2 are pure TypeScript with Vitest. The first visually testable milestone is the end of task 4 (`npm run dev`). `src/core` is not touched.

- [x] 1. Pure helpers
  - [x] 1.1 Create `src/store/beltModel.ts`: `buildSlots`, `canAddSticker`, `canRemoveSticker`, `critterSizeText`, `hasHammer`, `needsRestartWarning`, `parseBeltKey` (filters through `STICKER_TYPES`, no casts), `nextSlotIndex`
    - _Requirements: 1.5, 2.1, 2.4, 3.1, 3.4, 4.2, 6.1, 8.1, 10.1_
  - [x] 1.2 Write `src/store/beltModel.test.ts`: slots for 2/3/6 stickers and duplicates; add/remove limits at 6 and 2; size text for 1, 2, 6; hammer present/absent; warning rule for all four playback states; `parseBeltKey` round trip; `nextSlotIndex` for a fresh match, after Steps (advances and loops), with an Enemy first in the queue, and with no living Player Critter
    - _Requirements: 10.1, 10.2_

- [x] 2. Selectors
  - [x] 2.1 Add `selectBeltKey`, `selectBeltLength`, `selectHasHammer`, `selectNextSlot` (returns `-1` for none) to `src/store/selectors.ts`
    - _Requirements: 3.3, 5.1, 8.3_
  - [x] 2.2 Extend `selectors.test.ts`: default belt, after `addSticker`, after `removeStickerAt`, after a few `step()` calls
    - _Requirements: 5.3, 10.2_

- [x] 3. Components
  - [x] 3.1 Create `Toybox.tsx`: 7 buttons in `STICKER_TYPES` order, emoji + short name, `aria-label="Add <name>"`, disabled at 6 or while a confirmation is open, sets the caption sticker on hover/focus/press
    - _Requirements: 1, 6.3, 7.1_
  - [x] 3.2 Create `Belt.tsx`: `<ol>` of 6 slots (filled = button with position number and `aria-label="Slot N: <name>. Remove"`, empty = outline), disabled at 2 or while confirming, `slot--next` highlight from `selectNextSlot`, `Critter Size: X Tiles` counter
    - _Requirements: 2, 3, 8_
  - [x] 3.3 Create `RestartWarning.tsx`: `role="alertdialog"`, "This restarts the match!", **Restart** and **Keep playing** (64px+), focus on Restart on mount, Escape cancels
    - _Requirements: 4.2_
  - [x] 3.4 Create `StickerDock.tsx`: pending-edit state, `requestEdit` / `confirm` / `cancel` (pause on open if playing, resume on cancel if it was playing), clear `pending` when playback becomes `idle` or `finished`, status line with the no-hammer hint (`role="status"`) and the sticker caption, both with reserved height
    - _Requirements: 4, 6, 7_

- [x] 4. Layout and wiring
  - [x] 4.1 Add dock styles to `src/index.css`: portrait single column, landscape two columns (left: status/Belt/Toybox, right: Controls 2x2), `.sticker-button`, `.belt`, `.slot`, `.slot--empty`, `.slot--next` (thick outline plus marker), `.critter-size`, `.dock__status`, `.restart-warning`; buttons stay at least 64x64; `prefers-reduced-motion` respected
    - _Requirements: 9_
  - [x] 4.2 Update `AppLayout.tsx`: dock renders `<StickerDock />` and `<Controls />`
    - _Requirements: 9.1_

- [x] 5. Integration and verification
  - [x] 5.1 Run `npx tsc -b`, `npm test`, `npm run lint`, `npm run build`
    - _Requirements: 10.3_
  - [x] 5.2 Manual check with `npm run dev`: add/remove stickers; limits at 2 and 6; Critter Size on the board matches the counter; hint appears/disappears; restart warning (Restart, Keep playing resumes, Reset closes it, no warning in idle/finished); next-slot highlight tracks a playing match; no scroll on iPad portrait and landscape
    - _Requirements: 10.4_

- [ ] 6. Out of scope (future specs)
  - Reordering stickers (next feature)
  - Editing the Enemy belt (Custom Sandbox); reuse `Belt` with a `species` prop
  - Final sticker art, audio, confetti, campaign progression
