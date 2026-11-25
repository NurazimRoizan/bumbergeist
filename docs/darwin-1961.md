# Darwin 1961: how it works

A one-page map of the Darwin 1961 mode for whoever works on it next. The player-facing explanation is the Manual in the app (`src/ui/darwin/manual.ts`); the rules and every decision are in `.kiro/specs/darwin-1961/` (requirements, design, tasks).

## What it is

A programming game after the 1961 Bell Labs game Darwin (source: the 1971 letter by McIlroy, Morris and Vyssotsky, `docs/references/`). Copies of the player's creature and of an opponent fill a 1D memory, the arena, and try to spread and to remove each other. It is the one part of the app made for grown-ups (see `.kiro/steering/product.md`). Opened from the home screen's "Darwin 1961" button.

Since the `darwin-playable` spec, the player builds a creature from **blocks** (Look around, If, Attack, Copy yourself, Poke deeper, Wait, Start over, a guided Raw instruction, and how many cells to hide). The blocks compile to the assembly-style language of the engine, which is still there for anyone who wants it (Show the code, Edit as code, the Code editor). The screen leads with a game: eight **missions** with stars, a first-run tour, a Test button, and results that name the block that went wrong.

## Where the code is

| Part | Where | Notes |
|---|---|---|
| Engine | `src/core/darwin/` | Pure TypeScript, no React or DOM. Assembler (`assemble.ts`), machine (`game.ts`), umpire (`umpire.ts`), start-up (`setup.ts`), snapshots and replay (`snapshot.ts`, `session.ts`), numbers and sentences (`stats.ts`), presets (`presets/`). |
| Blocks | `src/core/darwin/blocks/` | The brain model (`types.ts`), checks and fixes (`check.ts`), the compiler to assembly with a block-to-line map (`compile.ts`), edits (`edit.ts`), reading saved brains (`parse.ts`), which block broke a rule (`blame.ts`), the presets as brains (`presetBrains.ts`). The engine is unchanged by any of it. |
| Missions | `src/core/darwin/missions/` | The eight missions, their star rules and reference creatures; table in `docs/darwin-missions.md`. |
| Store and run loop | `src/store/darwin*.ts` | `darwinStore` (programs with an optional `brain`, setup, the workshop and its undo, progress, the mission in play, throttled view), `darwinStorage` (`chompchomp.darwin.*` keys, including `progress`), `darwinConfig` (setup or mission to engine config, `nextGameConfig`), `darwinRunner` (frames, speed, time budget), `darwinRuntime` (the live instances, loaded with the screen), `darwinResetHook` (lets the shell and Reset saved data reach the mode without loading it). |
| Screen | `src/ui/darwin/` | `DarwinScreen` (Arena, Build, Missions; Menu with Library, Setup, Guide), `PlayArea` (mission banner, play bar, score strip, mission result), `Workshop` and `BlockCard` (the blocks), `TestCard`, `CodeView`, `MissionsSheet`, `Coach` (the tour), the arena canvas (`arena/`), the old playback tools (`Playback.tsx`, under More controls), editor, Guide (`ManualView`), Library, Setup, the text alternative. Pure helpers with tests: `workshopModel`, `playModel`, `coachModel`, `codeViewModel`. |
| Sound | `src/audio/darwinCues.ts` | Reuses the game's cues, at most 4 a second. |

The mode is its own download (60.0 KB of script and 4.8 KB of styles, gzipped, at the end of darwin-playable; budget 64 KB and 6 KB, checked by `node scripts/bundle-sizes.mjs --darwin-budget`); the kids' game does not load any of it.

## The rules in one paragraph

Only one individual runs at a time. It keeps control until it probes a protected cell of any other individual (its own copies too), which hands control to that individual, at its entry point. PROBE returns what is at a cell and the free space around it; KILL and CLAIM must stay inside what the last probe found; writing anywhere but your own species' cells, running data, leaving your block, leaving the arena, or running 2,000 instructions without an umpire call removes the whole species. The game ends when one species is left or time runs out (then the most cells wins). The deviations from 1961 are D-A to D-J in the requirements and in the Manual.

## Checks

| Command | What it does |
|---|---|
| `npm test` | All unit tests, including the engine's fuzz, determinism, replay and speed tests, the presets' claims, and that every Manual sample assembles. |
| `DARWIN_REPORT=1 npx vitest --run src/core/darwin/presets/presets.report` | The preset balance tables in `docs/darwin-balance.md`. |
| `npm run build && npm run darwin-smoke` | Plays the mode in headless Chrome: a whole game, the controls, the log, the result, the editor, the Library, the Setup, Back. |
| `node scripts/darwin-workshop.mjs` | Builds a creature with the real blocks at 360, 768 and 1,400 px in both themes: a fix, undo, the code view, Test, Play; no sideways scrolling, no control under 44 px. |
| `node scripts/darwin-game.mjs` | A first visit in both themes at three widths: mission 1, the tour to the end, stars saved, the next mission, the missions sheet, leaving a mission, a reload. |
| `node scripts/darwin-a11y.mjs` | Names of controls, Tab order and focus rings, WCAG AA text contrast, reduced motion. Results in `docs/darwin-accessibility-check.md`. |
| `DARWIN_REPORT=1 npx vitest --run src/core/darwin/missions/missions.report` | The mission table in `docs/darwin-missions.md`. |
| `DARWIN_REPORT=1 npx vitest --run src/core/darwin/missions/speed.report` | How long whole games take with no drawing (why Test needs no worker). |
| `npm run build && npm run darwin-layout` | 360, 768 and 1,400 px in both themes: no sideways scrolling, no control under 44 px, page order; saves screenshots in `docs/`; it also reports header rows and where the arena starts, and saves the settings modal (`docs/settings-*.png`). |
| `node scripts/darwin-sheets.mjs` | The Setup and Library dialogs at 360 and 1,400 px in both themes: fits the screen, no sideways scrolling, no control under 44 px; saves `docs/darwin-sheet-*.png`. |
| `node scripts/darwin-editor-wrap-check.mjs` | The editor wraps a long line and keeps its line numbers level with the lines, at 360 and 1,400 px. |
| `node scripts/bundle-sizes.mjs` | Gzipped size of every built script and style, and which ones the first page loads. |
| `node scripts/darwin-preview.mjs` | Draws `docs/darwin-arena-preview.png` with the real arena code. |
| `?darwin-debug` in the address | Puts the arena's draw times in `window.darwinArenaStats`. |

## Spacing

The Darwin screen, the home screen and the settings modal take every gap and padding from the `--space-1` to `--space-8` scale (4, 8, 12, 16, 24, 32, 48, 64 px) in `src/index.css`. `src/ui/spacingContract.test.ts` fails on a hard-coded pixel value in `darwin.css` or in the `.home*` and `.settings*` rules. Shared rules (`.nb-button`, `.bottom-sheet`, `.sound-panel`) keep their values because the kids' game uses them. Spec: `.kiro/specs/ui-polish-spacing/`.

## Things to know

- The game is deterministic: the same programs, settings and seed always give the same game. Replay restores the nearest snapshot (every 10,000 instructions) and runs forward.
- The arena never wraps. Programs learn the arena size from `ARENA` and their own address with `&`.
- A program must move its scan pointer before it probes: when a probe hands control away, the program later starts again at its entry point.
- With the protected-cell limit at 0, control only passes when someone dies, so whoever starts first wins.
- A brain the workshop accepts always assembles (a property test builds thousands of random ones). A block that reacts to a look before any Look is an error, because the umpire removes a creature that kills or claims without looking first (D141).
- Saved programs have an optional `brain`. Without it a program is a code creature and opens in the Code editor; the saved `text` of a brain is its last compile, for export and older builds. An exported creature carries its blocks in one comment line (`; blocks: ...`), so the file is still a valid program.
- The tour's CSS classes are `darwin-tour`: the kids' tutorial already owns `.coach` in `src/index.css`.
