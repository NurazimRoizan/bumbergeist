# Implementation Plan: Core v2 - Directions, Torus Arena & Snake Movement

Order is chosen so each step is testable on its own and the "before" balance numbers are captured on the untouched v1 engine. Tasks 2-7 are pure TypeScript with Vitest. The first visually testable milestone is the end of task 10 (`npm run dev`). Tests that change on purpose get a comment saying why (Requirement 12.2).

- [x] 1. Baseline and references
  - [x] 1.1 Create `src/core/balance.report.test.ts` (runs only when `BALANCE_REPORT=1`, otherwise `describe.skip`): each preset L1-L4 against four Player belts (`HOP, BONK, EGG`; `FAR, BONK`; `HOP, FAR, SPIN, BONK, EGG, SHELL`; `SHELL, SLIDE`), to the time limit or knockout; prints a table of winner counts, draws and average rounds. Uses only `makeBelt(types)`, `createInitialState`, `stepSimulation`, so it runs unchanged on v1 and v2
    - _Requirements: 11.3_
  - [x] 1.2 Run the harness on the untouched v1 engine and save the results as the "before" table in `docs/balance-report-v2.md`; also record how many cells `PEEK_HOP` can ever probe from the default start (v1 imbalance)
    - _Requirements: 11.3_
  - [x] 1.3 Correct `core-simulation-engine/design.md` §11 using design §13 of this spec (the paper does not say the arena wraps; kill and claim wording)
    - _Requirements: Background_

- [x] 2. Geometry
  - [x] 2.1 Add `Direction` and `StartFacing` to `types.ts`; add `DIRECTIONS`, `oppositeOf`, `stepCell`, `scanStep`, `areTorusAdjacent`, `advanceCursor` to `address.ts`; mark `wrapAddress` `@deprecated` (still exported)
    - _Requirements: 1.1-1.7_
  - [x] 2.2 Extend `address.test.ts`: `stepCell` wraps on all four edges, large and negative distances, 8 steps returns to the start; `scanStep` for RIGHT equals the v1 ring and DOWN is column-major; `areTorusAdjacent` includes edge wraps and excludes diagonals; `advanceCursor` with distance 5 equals `scanStep`; with distance 2, 64 consecutive steps visit all 64 cells exactly once for every start cell and every direction
    - _Requirements: 1.1-1.7, 3.1_

- [x] 3. Belt model
  - [x] 3.1 Add `directional` and `direction` to `Sticker`, `BeltEntry` and `BELT_BAD_DIRECTION` to `types.ts`; update the catalog (defaults RIGHT/RIGHT/LEFT/RIGHT, non-directional `UP`) and the kid-friendly tooltips in `stickers.ts`; make `makeBelt` accept `StickerType | BeltEntry`; add `entriesOf`; extend `validateBelt` to reject bad directions
    - _Requirements: 2.1-2.6_
  - [x] 3.2 Extend `stickers.test.ts`: catalog fields, defaults, forced `UP` for non-directional, entries input, duplicates with different directions, bad direction rejected, `entriesOf` round trip
    - _Requirements: 2.1-2.6, 12.1_

- [x] 4. State and invariants
  - [x] 4.1 Add `startFacing` to `SimulationState`; implement `spawnBody(species, facing, length)` with the four layouts from design §4; extend `createInitialState` with the facing parameter; carry it through `setBelt`, `resetMatch`, `cloneState`
    - _Requirements: 6.1-6.6_
  - [x] 4.2 Replace the contiguous-address invariant with "consecutive cells are torus-adjacent"; keep the rest
    - _Requirements: 7.1, 7.2_
  - [x] 4.3 Extend `state.test.ts`: spawn layouts for lengths 2-6 and all four Player/Enemy facing combinations (no overlap, no wrap at spawn, head at the expected cell, LEFT equals v1), reset and `setBelt` keep facings, invariant detects a disconnected body and accepts a body that wraps an edge
    - _Requirements: 6, 7_

- [x] 5. Rules
  - [x] 5.1 Change `RuleFn` to receive the slot; update `step.ts` to pass `belt[pc]`; add `direction` to the `PEEK_PING`, `EGG_HATCH`, `SLIDE` effects and `vacated` to `SLIDE` in `types.ts`
    - _Requirements: 3.5, 4.4, 5.5_
  - [x] 5.2 `rules/peek.ts`: HOP/FAR via `advanceCursor` in the slot direction; Spin tries UP, RIGHT, DOWN, LEFT on the torus (UP fallback); effects carry the direction. Update `peek.test.ts`: all four directions hit and miss, RIGHT matches v1 values, Spin order and torus wrap (no row skew), combo cap, shield, lock steal, miss keeps the belt slot
    - _Requirements: 3_
  - [x] 5.3 `rules/slide.ts`: snake movement (head steps, body follows, tail cell vacated), blocked on any occupied target, effect fields. Update `shell-slide.test.ts`: four directions, blocked, wrap across an edge (still a valid body), length unchanged, board and critter stay consistent, `vacated` correct; Shell cases unchanged
    - _Requirements: 4_
  - [x] 5.4 `rules/clone.ts`: `findCloneWindow(board, tail, length, direction)` with `scanStep` starts and `stepCell` window cells; effect carries the direction. Update `clone.test.ts`: windows for all four directions, window that wraps within its row, own-body blocking, 16-candidate limit, cramped, population cap, baby is the line head-first and queued behind the parent
    - _Requirements: 5_

- [x] 6. Presets and integration
  - [x] 6.1 `presets.ts`: `beltTypes` becomes `belt` (types or entries) with default directions; update `presets.test.ts`; keep names and descriptions
    - _Requirements: 11.1_
  - [x] 6.2 Review `step.test.ts` and `simulation.test.ts`; every expectation that changes gets a comment; each preset vs the default belt still produces a winner by the limit with invariants after every Step
    - _Requirements: 11.2, 12.2_
  - [x] 6.3 Create `src/core/fuzz.test.ts`: seeded random legal belts (random types and directions, lengths 2-6, random facings), up to 300 Steps each, `assertInvariants` after every Step, determinism, and a deep-frozen input never mutated
    - _Requirements: 7.3, 7.4_
  - [x] 6.4 Update the barrel `index.ts` (new exports) and run `npx tsc -b` for the core
    - _Requirements: 12.3_

- [x] 7. Store and belt helpers
  - [x] 7.1 `store/beltModel.ts`: work on `BeltEntry[]`; `toBeltKey`/`parseBeltKey` with `TYPE:DIRECTION`; add `setDirectionAt`; update `moveSticker`, `appendSticker`, `removeAt`, `hasHammer`, `nextSlotIndex`; extend `beltModel.test.ts` (key round trip with directions, unknown parts dropped, `setDirectionAt` on directional, non-directional and out-of-range slots)
    - _Requirements: 8.2, 8.4_
  - [x] 7.2 `useGameStore.ts`: belts as `BeltEntry[]` (`DEFAULT_PLAYER_BELT`, `customEnemyBelt`, `setPlayerBelt`, `setSpeciesBelt`, `setCustomEnemyBelt`, `addSticker(type, direction?)`), new `facing` state and `setFacing` (Enemy only in CUSTOM; presets reset the Enemy to LEFT; resets to idle, stops the clock, bumps `matchId`); update `selectors.ts` (`selectFacingOf`) and the store, selector and lifecycle tests
    - _Requirements: 8.1, 8.3, 8.5_

- [x] 8. Balance after
  - [x] 8.1 Run the harness on v2 (`BALANCE_REPORT=1`), add the "after" table and notes to `docs/balance-report-v2.md` (including that Frog Peek now covers all 64 cells and any preset that became trivial or unwinnable); tune presets only if the report shows a problem, and record the reason
    - _Requirements: 11.3, 11.4_
    - _Status: the "after" report and tuning options are written in `docs/balance-report-v2.md`; Level 2 was tuned with the owner's choice: its second Frog Peek looks up (the starter belt had started losing to it because of the Frog Peek coverage fix)._

- [x] 9. Scene
  - [x] 9.1 `scene/effects.ts` and `effects.test.ts`: read the new effect fields; `effectRunner.ts`: slide tween from `old = [cells[1..], vacated]` when plain grid-adjacent, blocked bump toward `stepCell(head, direction, 1)`
    - _Requirements: 10_

- [x] 10. Belt UI
  - [x] 10.1 `Belt.tsx`: arrow badge on every directional slot (text arrows, bottom-left); `SlotActions.tsx`: four direction buttons for directional stickers, icon-only Move/Remove squares when shown; `StickerDock.tsx`: direction edits through `requestEdit`, Toybox adds with the default direction
    - _Requirements: 9.1-9.4_
  - [x] 10.2 Create `FacingSwitch.tsx` (LEFT / DOWN for the edit target; Enemy only in Custom Sandbox) in the belt row; add styles to `index.css`; update the sticker captions
    - _Requirements: 9.5, 9.6_

- [x] 11. Integration and verification
  - [x] 11.1 Run `npx tsc -b`, `npm test`, `npm run lint`, `npm run build`
    - _Requirements: 12.3_
  - [x] 11.2 Headless browser check (temporary scripts, not committed): choose directions on slots, arrow badges, restart warning on direction and facing changes, start facing LEFT and DOWN layouts on the board, dock fits iPad sizes (decide the facing control placement), a full match with directional belts, no page errors
    - _Requirements: 12.4_
  - [x] 11.3 Human check on a real iPad: feel of the direction buttons and arrow badges, how the directional play reads
    - _Requirements: 12.5_

- [ ] 12. Out of scope (future specs)
  - Relative headings and a Turn sticker
  - Adaptive "Master Fox" AI, protected cells
  - Audio, final art, campaign progression, drag-and-drop reordering
