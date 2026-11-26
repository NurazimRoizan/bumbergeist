# Implementation Plan: Peek from the head, and adjustable patience

- [x] 1. Baseline: win rates and knockout counts of the 27 levels under the old rule (level lab, budget 4000), kept for comparison in `docs/campaign-balance.md`
  - _Requirements: 4.2_
- [x] 2. Engine
  - [x] 2.1 Add `peekCell` and use it in Frog and Far Peek; remove `advanceCursor`
    - _Requirements: 1.1-1.6_
  - [x] 2.2 Rewrite the tests that asserted the scan (`peek.test.ts`, `address.test.ts`, `shell-slide.test.ts`, `state.test.ts` if affected); add the cases of requirement 5.1
    - _Requirements: 5.1_
- [x] 3. Adjustable patience
  - [x] 3.1 `patiencePreference.ts` (pure parse/serialize, storage wrapper) with tests
    - _Requirements: 3.1, 3.2_
  - [x] 3.2 Game store: allow `setPatience('PLAYER')` outside lessons, save the preference, apply it when a campaign level or daily puzzle starts; tests
    - _Requirements: 3.1-3.3, 3.5_
  - [x] 3.3 `PatienceControl` component on the sandbox, campaign and daily screens; undo; accessibility
    - _Requirements: 3.5, 3.7_
- [x] 4. Content
  - [x] 4.1 Report test `migrate.report.test.ts` and the variants search
    - _Requirements: 4.1, 4.2_
  - [x] 4.2 Rebuild the 27 campaign levels in `levels.ts` (all `playerPatience: 8`), update `docs/campaign-balance.md`
    - _Requirements: 4.1, 4.2, 5.2_
  - [x] 4.3 Re-prove the 5 tutorial lessons in `tutorialBelts.ts`
    - _Requirements: 4.3_
  - [x] 4.4 Regenerate the daily pool (`npm run daily-gen`), update `docs/daily-pool.md`
    - _Requirements: 4.4, 5.2_
- [x] 5. Text and docs
  - [x] 5.1 Sticker tooltips and rule text for Frog and Far Peek
    - _Requirements: 4.5_
  - [x] 5.2 Amend the decision log of `core-v2-directions`
    - _Requirements: 5.3_
- [x] 6. Final check: whole test suite, lint, type check (`tsc -b`): 2344 tests pass, 0 lint warnings, no type errors
- [x] 7. Amendment: a repeated peek sweeps (requirement 2.3 to 2.5): `peekDistance`, `distance` on `PEEK_PING`, tests, and levels, lessons and daily pool re-proved

## Open items

- (Done) The sandbox start: the enemy stands at cells 12 and 20 (head 20, facing down) and the default belts play a short story, pinned by a test in `useGameStore.test.ts` (`SANDBOX_FACING`, `SANDBOX_HEADS`).
- The patience control and its layout were not checked in a browser (phone width included).
- A Far Peek of 5 on an 8-wide board wraps round the edge for heads in columns 3 to 7; the ping animation does not show the wrap.
- Tutorial lesson 5 (hide): the player's Frog Peek now looks RIGHT; its coach text was checked for a direction word and has none, but the lesson should be played once.
