# Implementation Plan: Core Simulation Engine

All work is in `src/core/` (no React/Three/Zustand imports). Tests are Vitest, colocated as `*.test.ts`. Run with `npx vitest --run`.

- [x] 1. Foundations
  - [x] 1.1 Replace the `PuzzleState` placeholder in `src/core/types.ts` with the full schema from design §2 (including `nextCritterSeq`, `VisualEffect`, `StepResult`, `Result`, `EngineError`)
    - _Requirements: 1.3, 2, 4.8_
  - [x] 1.2 Create `address.ts` (`BOARD_SIZE`, `GRID_WIDTH`, `wrapAddress`, `toRowCol`) with `address.test.ts`
    - _Requirements: 1.1, 1.2_
  - [x] 1.3 Create `stickers.ts` (catalog of 7 stickers, `getSticker`, `validateBelt` returning `Result`) with tests
    - _Requirements: 2.1, 2.6_
  - [x] 1.4 Create `presets.ts` (L1–L4 belts plus kid-friendly `description`, L3 = "Tiny and tricky!") with `presets.test.ts`
    - _Requirements: 11_

- [x] 2. State and invariants
  - [x] 2.1 Create `state.ts`: `createInitialState`, `setBelt`, `occupy`/`vacate` helpers, `cloneState`
    - Player head 8, Enemy head 49, ascending bodies, queue `['P-0','E-0']`
    - _Requirements: 2.2–2.5, 3_
  - [x] 2.2 Implement `assertInvariants` (board vs. critters, lengths, contiguity, queue, lock validity)
    - _Requirements: 12.1_
  - [x] 2.3 Write `state.test.ts`: all 25 belt-length pairs, determinism, belt errors, `setBelt` resets
    - _Requirements: 3.4–3.6_

- [x] 3. Turn engine skeleton
  - [x] 3.1 Create `turn.ts` (`wakeCritter`, `endTurn`) and `victory.ts` (`knockoutWinner`, `timeLimitWinner`)
    - _Requirements: 4.4, 4.6, 10_
  - [x] 3.2 Create `step.ts` with the dispatch table (`Record<StickerType, ...>`), clone-on-entry, winner stickiness
    - _Requirements: 4.1–4.3, 4.5, 4.7_

- [x] 4. Sticker rules (each with its own test file)
  - [x] 4.1 `rules/peek.ts`: HOP, FAR, SPIN; hit/miss, shield, lock steal, combo cap of 6, `lastProbedBy`
    - _Requirements: 5_
  - [x] 4.2 `rules/bonk.ts`: kill, fizzle, stale lock, queue removal, knockout
    - _Requirements: 6_
  - [x] 4.3 `rules/clone.ts`: `findCloneWindow` (16 start offsets, wrap-around), spawn, cramped
    - _Requirements: 7_
  - [x] 4.4 `rules/shell.ts`: enemy lock cleared, `SHIELDED` survives turn-end, expires on next wake
    - _Requirements: 8_
  - [x] 4.5 `rules/slide.ts`: shift by −1, blocked case, wrap at index 0
    - _Requirements: 9_

- [x] 5. Integration and verification
  - [x] 5.1 `step.test.ts`: input deep-frozen and unmutated, queue rotation, turn counting, time-limit territory win/draw, knockout precedence
    - _Requirements: 4, 10, 12.4_
  - [x] 5.2 Add all-Peek belt test confirming the combo cap
    - _Requirements: 5.5, 12.5_
  - [x] 5.3 Simulation test: each preset vs. default Player belt (`PEEK_HOP, BONK_HAMMER, CLONE_EGG`), `assertInvariants` after every Step, expect a non-null winner by the turn limit
    - _Requirements: 12.3_
  - [x] 5.4 Create `index.ts` barrel export; run `npx tsc -b`, `npx vitest --run`, and the project linter
    - _Requirements: 1.4, 12_

- [ ] 6. Out of scope (future specs)
  - Zustand store wiring and playback timer (600/300/120 ms)
  - 8×8 board rendering, Sticker Belt UI, animations, audio, confetti
  - Classic 1961 ruleset flag; "Master Fox" adaptive level
