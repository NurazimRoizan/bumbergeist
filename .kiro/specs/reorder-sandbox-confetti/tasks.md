# Implementation Plan: Sticker Reordering, Custom Sandbox Enemy Belt & Confetti

Order is chosen so each step is testable on its own; tasks 1-3 and 5.1 are pure TypeScript with Vitest. The first visually testable milestone is the end of task 6 (`npm run dev`). `src/core` is not touched.

- [ ] 1. Pure helpers
  - [x] 1.1 Extend `src/store/beltModel.ts`: `moveSticker`, `appendSticker`, `removeAt`; `nextSlotIndex(sim, species = 'PLAYER')`
    - _Requirements: 3.1, 3.2, 4.4_
  - [x] 1.2 Extend `beltModel.test.ts`: move left/right, bounds, duplicates, out of range, non-adjacent, no mutation; `appendSticker`, `removeAt`; `nextSlotIndex` for `ENEMY`
    - _Requirements: 3.3_

- [ ] 2. Store
  - [x] 2.1 Add `matchId` (incremented in `applyFreshMatch`) and `setSpeciesBelt(species, types)` to `useGameStore.ts` (`ENEMY` applies only when the opponent is `CUSTOM`)
    - _Requirements: 1.4, 5.1, 5.2_
  - [x] 2.2 Extend `useGameStore.test.ts`: `matchId` bumps on reset, opponent change and belt change, not on ticks; `setSpeciesBelt` for both species, ENEMY ignored outside CUSTOM, invalid belts unchanged, clock stops and state returns to `idle`
    - _Requirements: 5.1-5.3_

- [ ] 3. Selectors
  - [x] 3.1 Add `selectBeltKeyOf`, `selectBeltLengthOf`, `selectHasHammerOf`, `selectNextSlotOf`, `selectMatchId` to `selectors.ts`; keep the PLAYER selectors as thin wrappers
    - _Requirements: 4.4, 5.4_
  - [x] 3.2 Extend `selectors.test.ts` for both species and the wrappers
    - _Requirements: 5.4_

- [ ] 4. Confetti logic
  - [x] 4.1 Create `src/ui/confettiPlan.ts` (`planConfetti(count, random)`, palette from `COLORS`, delay + duration at most 2500 ms)
    - _Requirements: 7.1, 7.2_
  - [x] 4.2 Write `confettiPlan.test.ts`: count (including 0), ranges, 2.5 s cap, palette, determinism
    - _Requirements: 7.3, 7.4_

- [ ] 5. Reorder and sandbox UI
  - [x] 5.1 Refactor `Belt.tsx` to take `species`, `selectedIndex`, `onSelect`, `locked`; slot press toggles selection; add `slot--selected` (thick border, offset, check marker)
    - _Requirements: 1.1-1.3, 1.5_
  - [x] 5.2 Create `SlotActions.tsx`: Move left / Move right / Remove (64px+, accessible names, disabled at the bounds and at 2 stickers)
    - _Requirements: 2.1, 2.2, 2.4_
  - [x] 5.3 Create `SpeciesSwitch.tsx`: two toggle buttons with name, tile count, `aria-pressed`, species fill; shown only in Custom Sandbox
    - _Requirements: 4.1, 4.2, 4.5_
  - [x] 5.4 Rework `StickerDock.tsx`: edit target (reset to PLAYER when leaving CUSTOM), selection validated by `matchId` and species, pending edit holding the final belt plus the index to keep selected, Escape clears selection, SlotActions replaces the Toybox row while a slot is selected, hint and caption follow the edit target, all edits through `setSpeciesBelt`
    - _Requirements: 1.4, 2.3, 2.5, 2.6, 4.3, 4.4, 5.5_
  - [x] 5.5 Add styles to `index.css`: `.slot--selected`, `.slot-actions`, `.species-switch`, `.species-switch__button`
    - _Requirements: 8_

- [ ] 6. Confetti UI and wiring
  - [x] 6.1 Create `Confetti.tsx`: overlay (`aria-hidden`, `pointer-events: none`, z-index below the banner), store subscription on "finished and Player won", imperative DOM pieces animated with `animejs`, reduced-motion skip, cancel and clear on `false` and on unmount
    - _Requirements: 6_
  - [x] 6.2 Mount `<Confetti />` inside the arena in `AppLayout.tsx`; add `.confetti` styles
    - _Requirements: 6.4, 6.8_

- [x] 7. Integration and verification
  - [x] 7.1 Run `npx tsc -b`, `npm test`, `npm run lint`, `npm run build`
    - _Requirements: 9.1_
  - [x] 7.2 Headless browser check (temporary scripts, not committed): select, move, bounds, remove, selection clearing on Reset and opponent change; switch present in Custom Sandbox and absent in presets; enemy edits; restart warning on moves; confetti on a Player win, none on an Enemy win, removed on Reset; no page errors; dock fits iPad sizes
    - _Requirements: 9.2_
  - [x] 7.3 Human check on a real iPad: how the reorder interaction and the confetti feel
    - _Requirements: 9.3_

- [ ] 8. Out of scope (future specs)
  - Drag-and-drop reordering
  - Audio, final art, campaign progression and saving the custom enemy belt
