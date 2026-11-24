# Darwin 1961: how it works

A one-page map of the Darwin 1961 mode for whoever works on it next. The player-facing explanation is the Manual in the app (`src/ui/darwin/manual.ts`); the rules and every decision are in `.kiro/specs/darwin-1961/` (requirements, design, tasks).

## What it is

A programming game after the 1961 Bell Labs game Darwin (source: the 1971 letter by McIlroy, Morris and Vyssotsky, `docs/references/`). The player writes a small program in an assembly-style language. Copies of it and of an opponent fill a 1D memory, the arena, and try to spread and to remove each other. It is the one part of the app made for grown-ups (see `.kiro/steering/product.md`). Opened from the home screen's "Darwin 1961" button.

## Where the code is

| Part | Where | Notes |
|---|---|---|
| Engine | `src/core/darwin/` | Pure TypeScript, no React or DOM. Assembler (`assemble.ts`), machine (`game.ts`), umpire (`umpire.ts`), start-up (`setup.ts`), snapshots and replay (`snapshot.ts`, `session.ts`), numbers and sentences (`stats.ts`), presets (`presets/`). |
| Store and run loop | `src/store/darwin*.ts` | `darwinStore` (programs, setup, editor, throttled view), `darwinStorage` (`chompchomp.darwin.*` keys), `darwinConfig` (setup to engine config), `darwinRunner` (frames, speed, time budget), `darwinRuntime` (the live instances, loaded with the screen), `darwinResetHook` (lets the shell and Reset saved data reach the mode without loading it). |
| Screen | `src/ui/darwin/` | `DarwinScreen`, the arena canvas (`arena/`), playback tools (`Playback.tsx`), editor, Manual, Library, Setup, intro, the text alternative. |
| Sound | `src/audio/darwinCues.ts` | Reuses the game's cues, at most 4 a second. |

The mode is its own download (37 KB of script and 2 KB of styles, gzipped, measured at the end of task 9); the kids' game does not load any of it.

## The rules in one paragraph

Only one individual runs at a time. It keeps control until it probes a protected cell of any other individual (its own copies too), which hands control to that individual, at its entry point. PROBE returns what is at a cell and the free space around it; KILL and CLAIM must stay inside what the last probe found; writing anywhere but your own species' cells, running data, leaving your block, leaving the arena, or running 2,000 instructions without an umpire call removes the whole species. The game ends when one species is left or time runs out (then the most cells wins). The deviations from 1961 are D-A to D-J in the requirements and in the Manual.

## Checks

| Command | What it does |
|---|---|
| `npm test` | All unit tests, including the engine's fuzz, determinism, replay and speed tests, the presets' claims, and that every Manual sample assembles. |
| `DARWIN_REPORT=1 npx vitest --run src/core/darwin/presets/presets.report` | The preset balance tables in `docs/darwin-balance.md`. |
| `npm run build && npm run darwin-smoke` | Plays the mode in headless Chrome: a whole game, the controls, the log, the result, the editor, the Library, the Setup, Back. |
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
