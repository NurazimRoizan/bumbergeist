# Darwin 1961: how it works

A one-page map of the Darwin 1961 mode for whoever works on it next. The player-facing explanation is the Manual in the app (`src/ui/darwin/manual.ts`); the rules and every decision are in `.kiro/specs/darwin-1961/` (requirements, design, tasks).

## What it is

A programming game after the 1961 Bell Labs game Darwin (source: the 1971 letter by McIlroy, Morris and Vyssotsky, `docs/references/`). Copies of the player's creature and of an opponent fill a 1D memory, the arena, and try to spread and to remove each other. It is the one part of the app made for grown-ups (see `.kiro/steering/product.md`). Opened from the home screen's "Darwin 1961" button.

Since the `darwin-playable` spec, the player builds a creature from **blocks** (Look around, If, Attack, Copy yourself, Poke deeper, Wait, Start over, a guided Raw instruction, and how many cells to hide). The blocks compile to the assembly-style language of the engine, which is still there for anyone who wants it (Show the code, Edit as code, the Code editor). The screen leads with a game: eight **missions** with stars, a first-run tour, a Test button, and results that name the block that went wrong. Since the `darwin-game-shell` spec it is also a **fixed game screen**: it fills the window and never scrolls (see "The screen" below).

## Where the code is

| Part | Where | Notes |
|---|---|---|
| Engine | `src/core/darwin/` | Pure TypeScript, no React or DOM. Assembler (`assemble.ts`), machine (`game.ts`), umpire (`umpire.ts`), start-up (`setup.ts`), snapshots and replay (`snapshot.ts`, `session.ts`), numbers and sentences (`stats.ts`), presets (`presets/`). |
| Blocks | `src/core/darwin/blocks/` | The brain model (`types.ts`), checks and fixes (`check.ts`), the compiler to assembly with a block-to-line map (`compile.ts`), edits (`edit.ts`), reading saved brains (`parse.ts`), which block broke a rule (`blame.ts`), the presets as brains (`presetBrains.ts`). The engine is unchanged by any of it. |
| Missions | `src/core/darwin/missions/` | The eight missions, their star rules and reference creatures; table in `docs/darwin-missions.md`. |
| Store and run loop | `src/store/darwin*.ts` | `darwinStore` (programs with an optional `brain`, setup, the workshop and its undo, progress, the mission in play, throttled view), `darwinStorage` (`bumbergeist.darwin.*` keys, including `progress`), `darwinConfig` (setup or mission to engine config, `nextGameConfig`), `darwinRunner` (frames, speed, time budget), `darwinRuntime` (the live instances, loaded with the screen), `darwinResetHook` (lets the shell and Reset saved data reach the mode without loading it). |
| Screen | `src/ui/darwin/` | `DarwinScreen` (the shell, the tabs, which drawer is open, the tour), `Drawer` and `shellMedia` (drawers; the two media queries the code needs), `PlayArea` (score bar, mission chip and its panel, control bar, mission result), `Workshop` and `BlockCard` (the workbench and the blocks), `TestCard`, `CodeView`, `MissionsSheet`, `Coach` (the tour), `ZoomPanel`, the arena (`arena/`: canvas, layout, zoom, overlays, drawing), the playback tools (`Playback.tsx`: controls, event log, graph, result), editor, Guide (`ManualView`), Library, Setup, the text alternative (`LiveSummary`). Pure helpers with tests: `workshopModel`, `playModel` (including `eventParts` and `groupNumbers`), `coachModel`, `codeViewModel`, `arena/zoom`, `arena/overlays`. |
| Sound | `src/audio/darwinCues.ts` | Reuses the game's cues, at most 4 a second. |

The mode is its own download (72.2 KB of script and 6.5 KB of styles, gzipped, at the end of darwin-game-shell; budget 76 KB and 7 KB, raised once from 64 and 6, decision D156; checked by `node scripts/bundle-sizes.mjs --darwin-budget`); the kids' game does not load any of it.

## The screen

The screen is a frame (spec `.kiro/specs/darwin-game-shell/`, decisions D147 to D156): it fills the window and the page never scrolls.

- **Shell** (`darwin.css`, the end of the file): a grid of top bar, stage and, under 1,000 px, a tab bar. From 1,000 px the area buttons sit in the top bar and Arena and Build are side by side. On a phone held sideways (wider than tall, under 560 px tall) a rail runs down the left and one area shows at a time. Under 320 px tall or wide the screen falls back to one scrolling column (`data-shell="scroll"`, `useShellFits`).
- **Arena**: a score bar and a mission chip on top, the arena fitted to the room left, a control bar below (Play, speed, Log, Graph, Zoom, More). Everything else is a **drawer** (`Drawer`, one open at a time, kept in `DarwinScreen`'s `sheet` state): score, mission, log, graph, zoom, more controls, the result, the Menu, Library, Setup, Guide, and Build's Test, Code, Advice and Study.
- **Zoom** (`arena/zoom.ts`, `zoomStore.ts`, `overlays.ts`): 1 to 8 times with the same rows and columns, pan by drag, wheel, two fingers or the keyboard cursor, an overview map while zoomed, and a magnifier (mouse, a finger held down, `M`). Keys `+`, `-`, `0`. Pan and pointer positions are refs: the arena never sets React state per pointer move.
- **Build** is a workbench: header row, a brain panel that scrolls, a status line, and a tray of blocks (one word each, one sideways row on phones, a column beside the brain in the rail layout).
- **Readable text** is numbers (D151): sentences 16 px and `--color-ink`, line height 1.55, lines of at most `56ch`, code 15 px at 1.6, `.darwin__meta` (14 px, grey) only for labels of up to five words, lists with 8 px or a line between rows (`.read-list`). Long help sits behind "More". When you add text, run `node scripts/darwin-a11y.mjs`: it measures all of this, and that nothing sticks out of its box (`scripts/darwin-read.inc.mjs`).

## The rules in one paragraph

Only one individual runs at a time. It keeps control until it probes a protected cell of any other individual (its own copies too), which hands control to that individual, at its entry point. PROBE returns what is at a cell and the free space around it; KILL and CLAIM must stay inside what the last probe found; writing anywhere but your own species' cells, running data, leaving your block, leaving the arena, or running 2,000 instructions without an umpire call removes the whole species. The game ends when one species is left or time runs out (then the most cells wins). The deviations from 1961 are D-A to D-J in the requirements and in the Manual.

## Checks

| Command | What it does |
|---|---|
| `npm test` | All unit tests, including the engine's fuzz, determinism, replay and speed tests, the presets' claims, and that every Manual sample assembles. |
| `DARWIN_REPORT=1 npx vitest --run src/core/darwin/presets/presets.report` | The preset balance tables in `docs/darwin-balance.md`. |
| `npm run build && npm run darwin-smoke` | Plays the mode in headless Chrome: a whole game, every drawer (opens, one at a time, Escape), the event rows, the result, zoom, pan, the overview map, the magnifier (mouse and touch hold), the Zoom drawer, the editor, the Library, the Setup, Back. Prints the arena's draw times at 2,000 and 10,000 cells, plain and zoomed with the magnifier on, against a budget of a 16 ms mean and a 100 ms worst frame. |
| `node scripts/darwin-workshop.mjs` | Builds a creature with the real blocks at 320, 360, 768 and 1,400 px and at 740 x 360 (the rail) in both themes: a fix in the Advice drawer, undo, the Code drawer, Test, Play. Fails when the tray runs off its panel, the screen scrolls, a control is under 44 px or anything scrolls sideways. |
| `node scripts/darwin-game.mjs` | A first visit in both themes at three widths: mission 1, the tour to the end (and that its bubble never covers the control it points at), stars saved, the next mission, the missions drawer, leaving a mission, a reload. |
| `node scripts/darwin-a11y.mjs` | Names of controls, Tab order and focus rings, focus into and back out of each drawer, WCAG AA text contrast, reduced motion, and the **readability and overflow check** over every view (Arena, Build, each drawer, the Guide, the result) at 320, 360, 740 and 1,400 px in both themes: text size, line height, line length, grey text, list spacing, code, and anything wider than its box. Prints `READABILITY OK` or the findings. Results in `docs/darwin-accessibility-check.md`. |
| `DARWIN_REPORT=1 npx vitest --run src/core/darwin/missions/missions.report` | The mission table in `docs/darwin-missions.md`. |
| `DARWIN_REPORT=1 npx vitest --run src/core/darwin/missions/speed.report` | How long whole games take with no drawing (why Test needs no worker). |
| `npm run build && npm run darwin-layout` | 320, 360, 768, 1,000 and 1,400 px, 740 x 360 and 930 x 430 (the rail), and the fallback at 300 x 568, 568 x 300 and 400% zoom, in both themes: the screen must not scroll where the shell fits (`darwin` and the document), nothing scrolls sideways, no control under 44 px; reports the top bar, the tab bar and the arena's box. Prints `LAYOUT OK` or the problems; saves `docs/darwin-layout-<size>-<theme>.png`, the home screen and the settings modal. |
| `node scripts/darwin-sheets.mjs` | The Setup and Library drawers, opened through the Menu, at 360 and 1,400 px in both themes: bottom on phones and side from 1,000 px, fits the screen, no sideways scrolling, no control under 44 px; saves `docs/darwin-sheet-*.png`. |
| `node scripts/darwin-scroll-check.mjs` | The Guide's contents links, in its drawer: a link scrolls the drawer's body to the section and focuses its heading, stays on Darwin, and the screen itself does not scroll. |
| `node scripts/darwin-editor-wrap-check.mjs` | The editor wraps a long line and keeps its line numbers level with the lines, at 360 and 1,400 px. |
| `node scripts/bundle-sizes.mjs` | Gzipped size of every built script and style, and which ones the first page loads. |
| `node scripts/darwin-preview.mjs` | Draws `docs/darwin-arena-preview.png` with the real arena code. |
| `?darwin-debug` in the address | Puts the arena's draw times in `window.darwinArenaStats`. |

## Spacing

The Darwin screen, the home screen and the settings modal take every gap and padding from the `--space-1` to `--space-8` scale (4, 8, 12, 16, 24, 32, 48, 64 px) in `src/index.css`. `src/ui/spacingContract.test.ts` fails on a hard-coded pixel value in `darwin.css` or in the `.home*` and `.settings*` rules. Shared rules (`.nb-button`, `.bottom-sheet`, `.sound-panel`) keep their values because the kids' game uses them. Spec: `.kiro/specs/ui-polish-spacing/`.

## Things to know

- Nothing in `src/core/` or in saved data changed for the fixed screen. Text from the engine (`resultText`, `summarize`) comes out ungrouped, so the UI runs it through `groupNumbers`.
- A drawer's content stays mounted while it is closed (so the log, the test and the editor keep their state); the screen's `sheet` state says which one is open. A drawer must close itself with `closeSheet(which)`, which only clears the state if that drawer is still the open one: closing one drawer to open another fires its close event after the new one is chosen.
- The tray's tile labels are one word each (`short` in `workshopModel.ts`); the full block names (`BLOCK_NAMES`, in the core) are used everywhere else.
- A headless browser draws no frames until it is asked to (a screenshot), so checks that wait for `requestAnimationFrame` work (a pointer move, the magnifier) must take one first.

- The game is deterministic: the same programs, settings and seed always give the same game. Replay restores the nearest snapshot (every 10,000 instructions) and runs forward.
- The arena never wraps. Programs learn the arena size from `ARENA` and their own address with `&`.
- A program must move its scan pointer before it probes: when a probe hands control away, the program later starts again at its entry point.
- With the protected-cell limit at 0, control only passes when someone dies, so whoever starts first wins.
- A brain the workshop accepts always assembles (a property test builds thousands of random ones). A block that reacts to a look before any Look is an error, because the umpire removes a creature that kills or claims without looking first (D141).
- Saved programs have an optional `brain`. Without it a program is a code creature and opens in the Code editor; the saved `text` of a brain is its last compile, for export and older builds. An exported creature carries its blocks in one comment line (`; blocks: ...`), so the file is still a valid program.
- The tour's CSS classes are `darwin-tour`: the kids' tutorial already owns `.coach` in `src/index.css`.
