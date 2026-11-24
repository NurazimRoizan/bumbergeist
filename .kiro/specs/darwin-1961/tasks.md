# Implementation Plan: Darwin 1961

Order: the engine first and finished (pure, tested, no UI), then the presets, then a bare-bones screen to play a real game in the browser, then the arena view, then the editor, manual and library, then the entry points. After each task the app builds and the kids' game is unchanged; a player cannot reach this mode until task 9. Do not edit `src/core/` outside `src/core/darwin/`. Do not change the 3D scene or the camera.

Read first: `requirements.md` and `design.md` in this folder, `docs/references/darwin-1971-extracted.txt` and `darwin-1971-notes.md`, and the decision log in `theme-foundation/requirements.md` (if a spec and the log disagree, the log wins). Stop and ask the owner when a decision is not covered; record answers as new D-numbers.

Gates after every task: `npm run build`, `npm run lint` (0 problems), `npm test` passing. Report the numbers.

- [ ] 1. Engine foundations (`src/core/darwin/`, pure)
  - [x] 1.1 Create `types.ts`, `isa.ts` (the instruction table: op, operand count, which operands are addresses, which are written) and `rng.ts` (mulberry32) with tests: every op in the table has a name and a rule; the rng is deterministic and uniform enough for placement *(done: `types.ts` (ops, modes, `Word`, `Species`, `GameConfig`, `Violation`, `GameEvent`, limits, `sizeCap`), `isa.ts` (the 15-instruction table with operand roles `value`, `address`, `write`, `data`), `rng.ts` (mulberry32). 13 tests. Gates: build, lint 0.)*
    - _Requirements: 2.2, 3.5; Design: 2, 4_
  - [x] 1.2 Create `assemble.ts` (`assemble`, `disassemble`) with tests: every op, every mode, labels as relative offsets, the three directives, ranges in `.protect`, every error in requirement 2.6 with its line and column, "did you mean", and the round trip `assemble(disassemble(w)) == w` for all ops and modes. It must never throw (fuzz it with random text) *(done: `assemble.ts` has `assemble(text, { sizeCap, protectedLimit })`, `disassemble` and `isEmptyWord`. Labels become distances from the using instruction and work in every mode except `=`; `label+n` and `label-n` are accepted; `.protect` takes numbers, labels and ranges. Errors carry line, column, length, message and an optional hint (did you mean, edit distance up to 2); up to 50 errors are returned and a program over 5,000 lines is refused. 32 tests, including 3,000 random texts that never throw and a round trip of every instruction in every mode. Gates: build, lint 0.)*
    - _Requirements: 2.1 to 2.7; Design: 2.4_
  - [x] 1.3 Create `game.ts` with the arena (typed arrays), individuals, `step(n, { stopOn })` and the instruction semantics for `DAT`, `NOP`, `MOV`, `ADD`, `SUB`, `JMP`, `JZ`, `JNZ`, `DJN`, `SEQ`, `SNE`, `SLT` (addressing modes, 32-bit wrap, own-write rule, fetch inside own block, executed data) with one test per op and mode and per violation of those kinds *(done: `state.ts` (the `Game` state in typed arrays, individuals in a map with ids that are never reused), `game.ts` (`createGame(config, placements?)`, `step(game, n, { stopOn })`, all 12 non-umpire instructions, the four operand modes, 32-bit wrap, own-write rule, fetch inside own block). A word that uses a number where a cell is needed (only possible by self-modification) is a new violation, `bad-operand`. 25 tests, one per op and mode and violation. Gates: build, lint 0.)*
    - _Requirements: 2.2, 2.3, 5.1, 5.2, 5.3; Design: 2.2, 2.3, 3.6_
  - [x] 1.4 Create `umpire.ts` and wire `PROBE`, `KILL`, `CLAIM` into `game.ts`: free-space limits, result cells relative to the cell they sit in, `lastProbe` (set, cleared on control change, per individual), the legality rules of 4.4, protected probe passing control to the entry point, a protected probe of a same-species sibling passing control (D-H), probing your own cell keeping control, kill with no occupant and the corpse keeping its words (D-J), claim into a space freed by a kill, claim size and free checks; every violation recorded with its exact kind and `violationText` *(done: `umpire.ts` has `probeCell`, `killAt`, `claimAt`, `freeLimits`, control passing and `violationText`. Probe results are stored relative to the cell they sit in and work directly as pointers (`CLAIM @res1`). Free-space limits come from a sorted list of block origins (binary search), not a walk over cells: this took the 10,000-cell speed test from 3.8 s to 0.7 s. A protected probe of any other individual passes control, same species included (D-H, D125); probing your own block keeps control. A dead individual keeps its words (D-J). A `Game.onEvent` callback receives every event, probes included, for the view effects; `recordProbes` decides whether probes are kept in the log. 28 tests including a copy loop that makes a copy of its program.)*
    - _Requirements: 4.1 to 4.8, 5.1, 5.4, 5.6; Design: 3_
  - [x] 1.5 Control and end: control on death (D-C), extermination, the loop limit (D-F), the time limit, end reasons and the winner by territory with a draw (D-E); `stats.ts` with cells per species, counters (individuals created, kills made and suffered) and the result summary; tests for each end reason *(done: control on death (next above, wrap, then any species), extermination, loop limit, time limit, end reasons and winner by territory, in `umpire.ts`; `stats.ts` has `summarize`, `cellsBySpecies`, `resultText`, `summaryText` and the population log. Tests in `game.test.ts`, `umpire.test.ts` and `session.test.ts`. The "no-individuals" end is only reachable by editing the state by hand, since a species left alone already wins; the test does that.)*
    - _Requirements: 5.5, 6.1 to 6.3; Design: 3.5, 3.7_
  - [x] 1.6 Create `setup.ts` (start-up placement, counts by `min(2000, A/(2M))`, seeded origins, no overlap, initial control) with tests: counts for several arena sizes and species sizes, no overlap over 200 seeds, same seed same layout, refusal when `S` is too large *(done: `startShare`, `startCount`, `placeIndividuals`, `firstToRun`, `validateConfig` with plain-language reasons. The check "species bigger than its starting share" can never fire, because the size cap (A/10) is below the share (A/8 or more for up to four species); the cap message covers it. 11 tests.)*
    - _Requirements: 3.1 to 3.5; Design: 4_
  - [x] 1.7 Create `snapshot.ts` (`snapshot`, `restore`, `runTo`) and the population sampling in `stats.ts` with tests: restore then run equals running straight through, for 50 random times; the sample count stays within about 1,200 points *(done: `snapshot.ts` (`takeSnapshot`, `restoreSnapshot`; owner arrays are rebuilt from the individuals, so a snapshot costs about 10 bytes a cell) and `session.ts` (`createSession`, `advance`, `seek`, master event list, population log, snapshot every `max(10_000, limit/300)`). Events and samples are recorded only the first time an instruction count is reached, so seeking never duplicates them, and the results do not depend on how a run was cut into batches (tested). Seeking to 50 random times gives exactly the state of running straight through.)*
    - _Requirements: 10.4, 10.6; Design: 5_
  - [x] 1.8 Add the cross-cutting engine tests: determinism (20 seeds twice, full event lists equal), fuzz (200 random programs and seeds: never throws, `owner` never shows overlap, always ends), performance (also one run at 10,000 cells; a default 1,000-cell, 2,000,000-instruction game; write the measured time into design section 5, and if it is over 2 s say so and ask the owner before changing the budget). `src/core` outside `darwin/` unchanged *(done: `engine.test.ts`. Determinism over 20 seeds (events, final state and population log equal). Fuzz over 200 games of random and mutated programs: never throws, `checkInvariants` (no overlap, counters match the arena, sorted block list matches) holds every 500 instructions, always ends; it reached 655 kills, 48 claims, 335 exterminations and 1,238 control changes. A bait-and-hunter game shows control bouncing and a kill. Speed, measured: 2,000,000 instructions take about 270 ms at 1,000 cells and 260 ms at 10,000 cells when run alone (the worst case, a probe every third instruction); inside the full parallel suite it took up to 1.2 s. A fixed limit failed in the parallel suite, so the test compares with a calibration loop timed at the same moment (limit: the larger of 2 s and 40 times the loop). `src/core` outside `darwin/` unchanged. Gates: build, lint 0, 2,027 tests passing.)*
    - _Requirements: 12.1 to 12.4; Design: 11_

- [ ] 2. Presets and balance (needs task 1)
  - [ ] 2.1 Write `presets/replicator.ts` (the template, about 30 cells) and prove it: assembles, makes a copy that itself reproduces, no violations against itself, population grows in most of 50 seeds. If the instruction set blocks something, stop and propose an ISA change to the owner before going on
    - _Requirements: 9.1, 9.3; Design: 7_
  - [ ] 2.2 Write `presets/virus.ts` (15 cells; protects `min(15, limit)` cells) and `presets/hunter.ts` (about 44 cells, loss flag and poke increment) and `presets/index.ts` with the one-line stories
    - _Requirements: 9.1, 9.3; Design: 7_
  - [ ] 2.3 Create the balance report (`presets.report.test.ts`, skipped by default, like the level lab reports) and `docs/darwin-balance.md`: each pair over at least 50 seeds at protected limits 20, 10, 5 and 0. Include how often siblings pass control back and forth. Check the three claims of requirement 9.2 (the Virus is never killed at limit 20; the Replicator's population grows; the Hunter beats the Replicator in most seeds), set the thresholds from the measured numbers, and turn them into real tests. Show the owner the table before finishing
    - _Requirements: 9.2, 9.4, 12.1_

- [ ] 3. Store, runner and a bare-bones screen (a text arena, to try a real game in the browser)
  - [ ] 3.1 Create `src/store/darwinStore.ts` (setup, programs, playback status and speed, throttled summary, cursor) and `darwinStorage.ts` (keys `chompchomp.darwin.programs`, `.setup`, `.seenIntro`; defensive parsing, a version field, never throws) with tests including corrupt values and that `resetSavedData` clears the prefix; hook the in-memory store into `resetApp`
    - _Requirements: 1.5, 8.5_
  - [ ] 3.2 Create `src/store/darwinRunner.ts`: the game object outside React state, a `requestAnimationFrame` loop with an accumulator and a time budget, speeds 1 to "as fast as possible", store updates at most 15 times a second, pause on event, restart with the same seed, snapshots every `max(10_000, limit/300)` instructions. Tests with a fake clock for the speed maths, the budget cap and pause on event
    - _Requirements: 10.2, 10.3, 10.7; Design: 6_
  - [ ] 3.3 Add the `darwin` screen to `screenStore` (`goDarwin`), mount a minimal `DarwinScreen` lazily in `AppShell` with a textarea, a setup, play/pause and a `<pre>` that prints the arena as text, behind a development-only entry (a query string `?darwin`) so the real home screen is unchanged. Check by playing a Replicator against the Hunter in the browser and write what was seen. Back button and `historySync` handled
    - _Requirements: 1.2, 1.4; Design: 10_

- [ ] 4. Arena view (2D toy shelf)
  - [ ] 4.1 Create `arena/layout.ts` and `arena/strips.ts` with tests: unique cell rects inside the canvas for several widths and cell counts; a block crossing a row break becomes two segments with matching caps and continue marks; the row address labels
    - _Requirements: 7.1, 7.2; Design: 8_
  - [ ] 4.2 Create `arena/patterns.ts`, `arena/glyphs.ts` and `speciesPalette` with a contrast test over both palettes (strip against tile, marks against strip, protected mark; 3:1 for non-text) and a test that the four patterns differ. Show the owner the glyphs (ghost, pumpkin, duck, crab) and the strips in both themes for approval before going on, and do not change the existing palettes
    - _Requirements: 7.2, 7.4, 7.9_
  - [ ] 4.3 Create `arena/draw.ts` and `arena/effects.ts` (tombstone tiles for corpses, the 10,000-cell small-tile mode, probe ring, kill bonk, claim sparkle, control arc, extermination, instruction-pointer and control highlight, the protected mark, reduced motion, an effect cap) and `ArenaCanvas.tsx` (resize, device pixel ratio, dirty-flag drawing, no store updates inside drawing). Measure the frame time at 2,000 cells and write it down
    - _Requirements: 7.3, 7.5, 7.6; Design: 8_
  - [ ] 4.4 Add the cell inspector and the keyboard cursor (arrow keys, Home/End, Go to address), the live region and the Details panel (`summaryText`, rate limited), and `role="img"` labelling, with tests for the keyboard model and the summary text
    - _Requirements: 7.7, 7.8_

- [ ] 5. Playback tools
  - [ ] 5.1 Controls (play/pause, step instruction, step to umpire call, step to control change, speed, restart, new game; Space toggles) and the timeline scrubber that jumps with `runTo`
    - _Requirements: 10.2, 10.4_
  - [ ] 5.2 Event log (filters by species and kind, click jumps the timeline and selects the cell, an "include probes" switch with the 50,000 cap and its note) and the pause-on-event menu
    - _Requirements: 10.5, 10.7; Design: 5_
  - [ ] 5.3 Population graph (SVG, species colors and patterns, a table alternative) and the result sheet (reason, winner, per-species numbers, exterminations with reasons, every program's source)
    - _Requirements: 6.3, 10.6, 10.8_

- [ ] 6. Editor and manual
  - [ ] 6.1 Editor pane: textarea with line numbers and error markers, live assembly after a 150 ms pause, the status line, the strip preview, the Tab-inserts-a-tab toggle, unsaved-changes guard, session draft kept when leaving the screen
    - _Requirements: 8.1, 8.2, 8.6_
  - [ ] 6.2 Manual: `manual.ts` as data (the rules in plain words, the instruction reference with one example each, the umpire calls, the deviations table copied from the requirements, a step-by-step replicator tutorial) and `ManualSheet.tsx`; a test **assembles every sample** in the manual; tooltips for the terms of art
    - _Requirements: 8.3, 11.2_

- [ ] 7. Library, setup and storage
  - [ ] 7.1 Library sheet (presets with stories and the "reconstruction" note, the template, saved programs; copy a preset into the player's programs; name, rename, duplicate, delete with confirm; import and export as `.txt`, paste box that assembles before accepting)
    - _Requirements: 8.4, 8.5, 9.1_
  - [ ] 7.2 Setup sheet (species 1 and 2 from the Library, arena size, protected limit, time limit, loop limit, seed with a random button; defaults as in 10.1; refuses a species too large for the arena with a plain message), saved with the last setup
    - _Requirements: 3.1, 3.3, 3.5, 9.4, 10.1_
  - [ ] 7.3 The intro card shown the first time (three sentences, for grown-ups and brave kids, link to the Manual)
    - _Requirements: 1.3_

- [ ] 8. The real screen
  - [ ] 8.1 Replace the bare-bones screen with the real layout (two panes above about 1,000 px, stacked below, readable at 360 px), both themes and the theme toggle, keyboard focus order and visible focus rings, 44 px targets, reduced motion
    - _Requirements: 11.1, 11.3, 11.4_
  - [ ] 8.2 Audio cues through `src/audio/darwinCues.ts` (confirm the cue ids in `cueMap.ts`; at most 4 cues per second; respects the sound menu) with a test of the rate limit
    - _Requirements: 11.5; Design: 10_

- [ ] 9. Entry points and release checks
  - [ ] 9.1 Add the home button under Today's puzzle with the title and tagline "Darwin 1961 - the original rules, nearly as the Bell Labs engineers played it"; remove the `?darwin` development entry; confirm the kids' Play flow and the other buttons are unchanged (the existing home tests pass without edits other than the new button)
    - _Requirements: 1.1, 1.2_
  - [ ] 9.2 `docs/assets-required.md` gets a short section on the four 2D species glyphs (the owner can replace them); `README` or `docs` gets a one-page "how Darwin 1961 works" pointing at the Manual
    - _Requirements: 7.2_
  - [ ] 9.3 Accessibility and responsive pass with the owner: keyboard only run through a whole game, screen reader read of the live region, contrast in both themes, 360 px wide check; write what was checked and what was not
    - _Requirements: 7.8, 7.9, 11.3, 11.4_
  - [ ] 9.4 Final gates: build, lint 0, all tests, `src/core` outside `darwin/` unchanged, bundle size of the lazy Darwin chunk and the unchanged kids' first-load size recorded; add the owner's decisions D117 to D123 to the log in `theme-foundation/requirements.md`
    - _Requirements: 12.6_

- [ ] 10. Stretch (only after task 9 and the owner says go)
  - [ ] 10.1 `runBatch` in `src/core/darwin/` with tests (same results as single runs for the same seeds, cancel works, progress reported), the "Run 20 seeds" button, progress bar, summary and per-seed list
    - _Requirements: 13.1 to 13.3; Design: 8b_