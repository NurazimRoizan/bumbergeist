# Implementation Plan: Darwin Playable

Order: slice A (tasks 1 to 4), then B (5 to 7), then C (8 to 10). Each slice ends in a state that can be merged. The design is `design.md`; the requirements are `requirements.md`.

**Gates after every task:** `npm run build`, `npm run lint` (0 problems), `npm test` passing. Report the numbers.

**Stop and ask** if a task seems to need a change in the engine files (`game.ts`, `umpire.ts`, `assemble.ts`, `isa.ts`, `types.ts`) or in the text presets. The plan assumes none.

Owner decisions made while working go into the decision log at the top of `.kiro/specs/theme-foundation/requirements.md` (next free D-number). D136 to D141 were added in slice A.

## Slice A: blocks, compiler, workshop

- [x] 1. Block core (pure TypeScript, `src/core/darwin/blocks/`)
  - [x] 1.1 Types and limits: `Block`, `Brain`, `RawOperand`, constants (40 blocks, depth 2, knob ranges), `newBlock(kind)` factory with default knobs, unique id helper (injectable for tests). *(done: `types.ts`)*
    - _Requirements: 2.1, 2.7; Design: 3_
  - [x] 1.2 Compiler `compile(brain, options)` with the layout, data cells and templates of design 4, the emitter that records line ranges and the word-to-block map, size failure message. *(done: `compile.ts`)*
    - _Requirements: 2.4, 6.1, 6.3; Design: 4.1 to 4.3_
  - [x] 1.3 Tests: every block alone and in sample brains assembles; cell order `me, res, res1, res2`; size count equals `assemble(...).species.size`; the map points at the right blocks; labels are unique in nested Ifs. *(done: `compile.test.ts`, 13 tests, including every instruction with every allowed operand kind)*
    - _Requirements: 6.2, 6.3_
  - [x] 1.4 Read `game.ts` for how a `Violation.pc` relates to an individual's origin and write `blockOfViolation(map, violation, origin)` with a test. *(done: `blame.ts`. Finding: `Violation.pc` is the absolute address and `Violation.individual` the id, but `exterminate` removes every individual of the species, so the origin is gone from the finished game. Task 8.3 must read the origin from the game one instruction before the violation, through a replay with the session.)*
    - _Requirements: 5.3; Design: 1, 7.5_
  - [x] 1.5 `check(brain, context)` with the rules and fixes of design 4.4, plus `applyFix`. One test per rule. *(done: `check.ts`, `check.test.ts`, 12 tests)*
    - _Requirements: 2.5, 3.5; Design: 4.4_
  - [x] 1.6 Property test: random valid brains (fixed seed) always assemble, and a short engine run against each preset raises no `kill-without-probe` or `claim-without-probe`. *(done: `property.test.ts`, 3,000 brains with raw blocks, and 300 standard brains played against the Replicator. It found that a reaction before any Look is removed by the umpire, so that rule became an error with a fix, D141.)*
    - _Requirements: 6.2_
  - [x] 1.7 Preset brains for Virus, Replicator, Hunter, checked against the thresholds in `docs/darwin-balance.md`. *(done: `presetBrains.ts`, `presetBrains.test.ts`: no rule breaks in any pairing, the Virus brain is never killed at limit 20, the Replicator brain grows in at least 45 of 50 games, and the Hunter brain beats both the Replicator text and the Replicator brain in at least 45 of 50. No template change was needed.)*
    - _Requirements: 6.4; Design: 5_

- [x] 2. Storage and the config seam
  - [x] 2.1 `parseBrain` (strict, never throws) and `brain?` on `SavedProgram`; `MAX_BRAIN_JSON` check; tests (old data unchanged, broken brain drops but text stays, unknown fields ignored). *(done: `blocks/parse.ts`, `darwinStorage.ts`; no version bump)*
    - _Requirements: 6.5, 8.5; Design: 6_
  - [x] 2.2 `choiceSource` compiles a brain with the setup's arena and limit; compile problems become plain slot problems. *(done: `darwinConfig.ts`; tests in `darwinWorkshop.test.ts`)*
    - _Requirements: 6.6; Design: 6_
  - [x] 2.3 Workshop state: open, edit, undo and redo (50), autosave; new creature with the starter brain; reset. *(done: in `darwinStore.ts` (`workshop`, `newCreature`, `openCreature`, `editBrain`, `undoBrain`, `redoBrain`) rather than a separate store, so Reset saved data and the programs list need no extra wiring. Every edit is saved at once, with no timer. Pure edits are in `blocks/edit.ts` with tests.)*
    - _Requirements: 2.1, 2.8, 6.7; Design: 6_

- [x] 3. Workshop UI (replaces the text box as the default in the Build tab)
  - [x] 3.1 Block words and sentences (`workshopModel.ts`, tested). *(done)*
    - _Requirements: 1.6, 2.3_
  - [x] 3.2 Components: brain list, block cards, shelf, steppers, Hide card, nested lists, size meter, strip preview, advice with Show me and fix buttons; up, down, delete buttons and drag. *(done: `Workshop.tsx`, `BlockCard.tsx`, `blockIcons.ts`; the tab is renamed "Build" with a Blocks / Code switch)*
    - _Requirements: 2.1, 2.2, 2.3, 2.5, 2.6, 7.1_
  - [x] 3.3 Screen reader and keyboard: names for every control, `aria-live` for moves, the brain as text. *(done. Not done: a full keyboard-only walk-through and a reduced-motion check; the workshop has no animation yet. Both are in 9.1.)*
    - _Requirements: 7.1, 7.3, 7.5_
  - [x] 3.4 Spacing and layout: tokens only in `darwin.css` (the spacing contract passes); new `scripts/darwin-workshop.mjs` at 360, 768, 1,400 px in both themes. *(done: no sideways scroll, no control under 44 px, no console problems; screenshots `docs/darwin-workshop-*.png`. The first run showed nested cards squeezed to a few letters a line at 360 px; each card is now a container that moves its buttons under the sentence when narrow.)*
    - _Requirements: 7.2, 8.4_

- [x] 4. Code view, Raw block, and Edit as code
  - [x] 4.1 Code view: generated text with block banners; the selected block's lines lit; a tapped line selects its block and is explained. *(done: `CodeView.tsx`, `codeViewModel.ts` with tests. Highlight goes both ways through the selection.)*
    - _Requirements: 3.1, 3.2_
  - [x] 4.2 Raw block: instruction picker and operand pickers with plain labels, limited by `ISA` roles; tested for every instruction and operand kind. *(done)*
    - _Requirements: 3.4, 3.5_
  - [x] 4.3 "Edit as code": adds a text copy and opens it in the existing editor. *(done)*
    - _Requirements: 3.3_
  - [x] 4.4 Library and export: presets get "Study this creature"; a brain exports as its code plus one comment line with the blocks, and importing that file brings the blocks back. *(done: `exportText`, `blocksIn` in `libraryModel.ts`, tested. "Copy to my programs" is now "Copy the code to my programs".)*
    - _Requirements: 3.6, 4.6_
  - [x] 4.5 `darwin-smoke` updated (Build tab opens on blocks; the editor is behind "Code") and all gates run. **Slice A checkpoint: stop and show the owner.**
    - _Requirements: 8.1, 8.3_

## Slice B: the game screen, missions, coach

- [x] 5. Layout and Play
  - [x] 5.1 Restructure `DarwinScreen`: header with Menu (Library, Setup, Guide); nav Arena, Build, Missions; one area at a time under 1,000 px, Arena and Build side by side above (D142); Missions as a sheet at every width (D144). *(done. The Manual tab became the Guide sheet; the Build panel keeps the Blocks / Code switch.)*
    - _Requirements: 1.1, 1.2, 1.3; Design: 7.1, 7.7_
  - [x] 5.2 Play area: one main button (Play, Pause, Keep playing, Play again, "Play the new version" when the creature or rules changed mid-game), speed beside it, the score strip (cells, alive, copies, removed, a bar of who holds the arena), and "More controls" with the old step, jumps, restart, timeline, pause-on, graph and log. *(done: `PlayArea.tsx`, `playModel.ts` with tests. The arena always shows the game Play would start, as long as it has not begun.)*
    - _Requirements: 1.1, 5.6; Design: 7.2_
  - [x] 5.3 Remember where the player left off: last area, last creature, last mission (`chompchomp.darwin.progress`). A first visit starts mission 1 (D144). *(done)*
    - _Requirements: 1.5_
  - [x] 5.4 Layout scripts and the spacing contract for the new structure. *(done: `darwin-layout.mjs` now skips hidden panels; spacing contract passes; arena top on a 360 x 780 phone is 639 px with the tour showing, about 475 px without.)*
    - _Requirements: 7.2, 8.4_

- [x] 6. Missions and Sandbox
  - [x] 6.1 `src/core/darwin/missions/`: types, `MissionOutcome`, the 8 missions with reference brains and star rules; a report test that prints the tuning table. *(done. Tuning showed the engine's `created` counts the start-up creatures, so stars use copies made (D145); mission 2 uses a 2,000-cell arena so there is room to grow; missions 7 and 8 score cells held, because winning fast was too easy for the Hunter brain. `docs/darwin-missions.md` is not written yet: the table prints with `DARWIN_REPORT=1 npx vitest --run src/core/darwin/missions/missions.report`.)*
    - _Requirements: 4.1, 4.2; Design: 8_
  - [x] 6.2 Tests: each reference brain earns 3 stars; an empty brain earns 0; the starter creature wins mission 1 with 3 stars; deterministic. *(done: `missions.test.ts`)*
    - _Requirements: 4.3_
  - [x] 6.3 Progress storage (`chompchomp.darwin.progress`, version 1), cleared by Reset saved data, tests. *(done)*
    - _Requirements: 4.7_
  - [x] 6.4 Missions UI: sheet with stars per mission, mission banner (goal, stars, hint, leave), "Try this" marks on the shelf (a word, not only colour), the result sheet with stars, the star lines met, a plain sentence of what happened (and a hint at 0 stars), "Try a change" and "Next mission". The free game is the Setup. *(done: `MissionsSheet.tsx`, `PlayArea.tsx`)*
    - _Requirements: 4.1, 4.4, 4.5; Design: 7.4_
  - [x] 6.5 "Study this creature" with an explanation per block. *(done in slice C: every block card has a "What does this do?" button that shows the block's explanation, on studied presets and the player's own creatures alike.)*
    - _Requirements: 4.6_

- [x] 7. First run
  - [x] 7.1 Tour of 4 steps pointing at real controls (Play, Build, an edit, Play again), each finished by doing it or by Next, skippable, saved as `coachDone`, offered again from the Menu. `IntroCard` removed. *(done: `Coach.tsx`, `coachModel.ts` with tests. Its classes are `darwin-tour`, because the kids' tutorial already owns `.coach` in `index.css`, which first made the card cover the whole screen.)*
    - _Requirements: 1.4, 1.5; Design: 7.6_
  - [x] 7.2 `darwin-smoke` updated; new `scripts/darwin-game.mjs`; all gates and screenshots at 360, 768, 1,400 px in both themes. **Slice B checkpoint: stop and show the owner.** *(done. The check found that on a phone the result sheet did not open while Build was showing; it now lives outside the panels.)*
    - _Requirements: 8.1, 8.3_

## Slice C: results and polish

- [x] 8. Results and Test
  - [x] 8.1 Measure a full headless run. *(done: `missions/speed.report.test.ts`. Every mission's reference game ends in under 90 ms; the slowest free game, two Viruses to 2,000,000 instructions, takes about 1,000 ms; Hunter against Hunter on 10,000 cells, 320 ms. No Web Worker: the test runs on the main thread in slices of 100,000 instructions with a pause between them (`testRun.ts`), so the page never freezes. Decision D146.)*
    - _Requirements: 5.5; Design: 7.5_
  - [x] 8.2 Test button and result card in the workshop: who won and why, cells, copies, removed, the mission's stars (recorded, it is the same game), a note when the creature changed since the test, and "Watch it" (plays the same game in the arena). *(done: `TestCard.tsx`; checked by `darwin-workshop.mjs`)*
    - _Requirements: 5.4, 5.5_
  - [x] 8.3 Block-aware removal text: "Your "Raw instruction" block got the creature removed: it wrote into ...", with "Show me the block" in the result sheet and "Show me" on the test card, which select the block in Build. *(done: `blameBlock` and `originOf` in `blocks/blame.ts` find where the offending creature lived from the start-up order and the copy events, as task 1.4 said was needed; no engine change. Tested on a real game.)*
    - _Requirements: 5.3_
  - [x] 8.4 Game-word event log ("Sleepy Sam removed a ... at cell 340", "made a copy at cell ...", "the turn passed to ..."), with the machine's own wording behind a "Machine wording" checkbox. *(done: `friendlyEventText` in `playModel.ts`, tested; the instruction number stays first so a line still jumps to its moment.)*
    - _Requirements: 5.2_
  - [x] 8.5 Themed characters for both species in the arena, with colour-blind-safe marks. *(Already done by darwin-1961: ghost and pumpkin, duck and crab heads, a different pattern per species, contrast tested in `arena.test.ts`.)*
    - _Requirements: 5.1_

- [x] 9. Polish, accessibility, size
  - [x] 9.1 Accessibility sweep. *(done: `scripts/darwin-a11y.mjs`, results and limits in `docs/darwin-accessibility-check.md`. No unnamed control, no text under AA, a focus ring on every Tab stop, reduced motion stops the tour's pulse, in both themes at 360 and 1,400 px. Nothing needed fixing. Not done: listening with a real screen reader.)*
    - _Requirements: 7.1, 7.2, 7.3, 7.5_
  - [x] 9.2 Size budget: **64 KB of script and 6 KB of styles, gzipped**, for the Darwin chunk, and no Darwin code on the first page. *(done: `node scripts/bundle-sizes.mjs --darwin-budget` exits 1 when broken. Now 60.0 KB and 4.8 KB.)*
    - _Requirements: 7.4_

- [x] 10. Docs and close
  - [x] 10.1 `docs/darwin-1961.md` (blocks, missions, the new screen, the new checks), a "Blocks and code" section at the start of the Guide, `docs/darwin-missions.md`, D-numbers in the theme-foundation log. *(done)*
    - _Requirements: 8.6_
  - [x] 10.2 Final run of all gates and browser checks; the Baseline table below. *(done)*
    - _Requirements: 8.1, 8.2, 8.3, 8.5_

## Baseline

| Check | Before the work (commit fed78fa) | After slice A | After slice B | After slice C |
|---|---|---|---|---|
| `npm test` | 2,164 passed, 0 failed, 4 skipped, 1 todo | 2,218 passed, 0 failed, 4 skipped, 1 todo | 2,235 passed, 0 failed, 5 skipped (the mission report), 1 todo | 2,239 passed, 0 failed, 6 skipped (two reports), 1 todo |
| `npm run lint` problems | 0 | 0 | 0 | 0 |
| Darwin script, gzipped | 37.8 KB | 52.0 KB | 56.8 KB | 60.0 KB (budget 64) |
| Darwin styles, gzipped | 2.7 KB | 3.9 KB | 4.7 KB | 4.8 KB (budget 6) |
| Kids' game loads Darwin code | no | no (`index.html` loads only `index-*.js` and `index-*.css`) | no | no |
| `npm run darwin-smoke` | passes | passes, no console problems | passes, no console problems | passes, no console problems |
| `node scripts/darwin-workshop.mjs` | (new) | passes at 360, 768, 1,400 px, both themes | passes | passes, with Test |
| `node scripts/darwin-game.mjs` | (new) | (new) | passes at 360, 768, 1,400 px, both themes | passes |
| `node scripts/darwin-a11y.mjs` | (new) | (new) | (new) | passes at 360 and 1,400 px, both themes |
| `npm run darwin-layout`, `node scripts/darwin-sheets.mjs` | pass | pass | pass (no sideways scroll, no control under 44 px) | pass |

Note on the first `npm test` run of the baseline: the console reported one failed file once, then a rerun with the JSON reporter showed 0 failed. It looked like a flaky run and did not happen again.
