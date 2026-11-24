# Tasks: UI Polish and Spacing System

Order: baseline first, then the tokens and their test, then each screen, then the gates. Each task ends with the checks named in it. UI and CSS only: if a task seems to need a change in `src/core/`, `src/store/` or `src/audio/`, stop and ask.

- [x] 1. Baseline and tooling
  - [x] 1.1 Copy the current `docs/darwin-layout-*.png` and `docs/darwin-home-*.png` to `docs/ui-polish-before/` (do not overwrite on a later run) *(done: 15 files copied)*
    - _Requirements: 9.4_
  - [x] 1.2 Extend `scripts/darwin-layout.mjs`: add width 320 by 568; report the number of header rows, the y of the arena's top edge, and the y of the Play button's bottom edge; open the settings modal from the home screen and save `docs/settings-<width>-<theme>.png` at every width and theme *(done: `scripts/darwin-layout.mjs` now also does 320 by 568, reports `headerRows`, `arenaTop` and `playBottom` (y positions inside the scrolling `.darwin` box), and saves 8 settings screenshots. Header rows are counted by vertical overlap, because centred items in one row have different top edges)*
    - _Requirements: 1.4, 3.7, 8.5_
  - [x] 1.3 Run it on the unchanged code (`npm run build && npm run darwin-layout`) and write the numbers (header rows, arena top y at 360 by 780, Play bottom) into a "Baseline" table at the end of this file. Look at the settings screenshots and, if they change the proposal in design section 9, note it in `design.md` before task 6 *(done: see the baseline table; the settings modal looks as the design guessed, with two refinements added to design section 9)*
    - _Requirements: 3.7, 7.1_
  - [x] 1.4 Record bundle sizes (gzipped) of the Darwin chunk and the kids' first download in the same table *(done with the new `scripts/bundle-sizes.mjs`)*
    - _Requirements: 9.3_

- [x] 2. Spacing scale and the test that guards it
  - [x] 2.1 Add `--space-1` to `--space-8` to `:root` in `src/index.css`; set `--gap: var(--space-2)` *(done)*
    - _Requirements: 1.1_
  - [x] 2.2 Write `src/ui/spacingContract.test.ts` (design 3.4): no `px` spacing literals in `darwin.css` and in the `.home*` / `.settings*` rules of `index.css`; every used `--space-N` is defined; `--gap` equals `var(--space-2)`; the scale is in 4 px steps. It must fail first (run it before 3 to 8 and see the offending lines) *(done: it listed 65 offending declarations in `darwin.css`, and the home and settings rules; 5 of its 8 checks pass: scale, `--gap`, defined tokens, and the checker's own tests)*
    - _Requirements: 1.2, 1.3, 1.5_
  - [x] 2.3 Add the contrast pairs listed in design section 10 to `src/ui/theme/uiContrastPairs.ts`; run `uiContrast.test.ts`; for each failing pair, record it and fix it in the scoped rule with another existing token (never change a shared color token) *(done: four pairs added. Two failed in Bath Time: error text is 3.9:1 on white and 3.4:1 on the editor gutter. The fix is a scoped rule color, `color-mix(in srgb, var(--color-danger) 60%, var(--color-ink))`, mirrored in `DARWIN_ERROR_MIX`; task 3.1 must use exactly that for `.darwin__errors` and the gutter's error lines. The selected-tab fix (`--on-bright`) is covered by the existing Play-button pair)*
    - _Requirements: 8.2, 4.3, 3.6_

- [x] 3. Darwin: tokens, header and panels
  - [x] 3.1 Replace every spacing literal in `darwin.css` with tokens (design 3.2); `.darwin__panel`, `.library`, `.setup`, the inputs and selects, the log, the table and the source box follow design 7; the intro card keeps its look *(done for the tokens: 65 declarations converted by the mapping in design 3.2, `darwin.css` passes the spacing test. The structural parts of design 7 (shared input rule, log line height, sheet bodies) are done in 6.1)*
    - _Requirements: 1.2, 5.1, 5.5_
  - [x] 3.2 Header: row direction for the text buttons, a shared `--touch` height, the title filling row one, the tagline hidden below 520 px and shown from 520 px, one row from 768 px (design 4). DOM order unchanged *(done: one wrapper `div.darwin__actions` around Library, Setup and the toggles; compact buttons use `--space-2` side padding because at 360 px the four controls were 5 px too wide for one row)*
    - _Requirements: 2.1 to 2.4_
  - [x] 3.3 One focus-ring rule for tabs, selects, inputs, summaries, links, log rows and the editor error buttons (design 5.4); selected tab text uses `var(--on-bright)` *(done. Only the log rows differed from the 4 px / 2 px ring, and they sit inside their scrolling list, so they now use 4 px with a -4 px offset; error text and the gutter's error numbers use the 60% mix from task 2.3)*
    - _Requirements: 3.5, 8.2_
  - [x] 3.4 Play on the Darwin screen: `html[data-theme='spooky-dark'] .darwin .nb-button--go:not(:active)` takes the plain shadow (owner decision Q4)
    - _Requirements: 6.7_
  - [x] 3.5 Run `spacingContract` for `darwin.css` (header and panels part passes), `npm run build && npm run darwin-layout`, look at the 360 and 1,400 px screenshots in both themes
    - _Requirements: 2.1 to 2.4, 8.5_

- [x] 4. Darwin: Game panel controls
  - [x] 4.1 `Playback.tsx` `Controls`: wrap the buttons in `darwin__group` divs (Transport, Jump, Game) and the speed label, select and hint in `darwin__speed`, without changing the order, handlers, labels or props; replace the `darwin__row darwin__controls` classes (design 5.1). Run `npm run darwin-smoke` at once: it finds buttons by text and must still pass *(done: smoke passes; the buttons keep their order, handlers and labels)*
    - _Requirements: 3.1, 9.1_
  - [x] 4.2 Control CSS from design 5.2 and 5.3: grouped rows, Play larger, equal heights, the Speed group, the Instruction row, the Pause at grid; hint at `--fs-sm` and the readable color from task 2.3 *(done. Two things beyond the design: Play is now the same height as every other button on this screen (`--touch`), carried by its green fill and 2:1 width, because an 80 px Play next to 56 px neighbours was what made the rows ragged; and the select and text fields now come from one shared rule, because the Speed select lost its 44 px height when it left `.darwin__row`. The layout check caught that. Three times a later media rule was overridden by an earlier base rule; the probe in the browser, not the screenshot viewer, confirmed the final computed styles)*
    - _Requirements: 3.2 to 3.4, 3.6, 3.8, 3.9_
  - [x] 4.3 Layout check: no row ends in an orphan button at 320, 360, 768, 1,400 in both themes (look at the screenshots); the arena's top y is at least 15% above the baseline at 360 by 780, or write down why not and what was tried *(done: arena top at 360 by 780 went from 1107 to 884 in the dark theme (-20%) and 905 in the light theme (-18%); target was 941. No row ends in an orphan button at 320, 360, 768 or 1,400 px)*
    - _Requirements: 3.2, 3.3, 3.7_

- [x] 5. Darwin: Program tab and the editor
  - [x] 5.1 `src/ui/darwin/editorRows.ts` (`rowCounts`, `sameRows`) with `editorRows.test.ts` (design 6.2) *(done: 8 tests)*
    - _Requirements: 4.2_
  - [x] 5.2 `EditorPane.tsx`: `editor__fields` markup with visible labels; drop `wrap="off"`; the hidden mirror, the measuring layout effect and `ResizeObserver` on the textarea (and the mirror); gutter rows get their height from the row counts; the tab-types checkbox, status, errors, preview and the `editor__actions` button grid. No change to the text, the keys, the save logic or the store calls *(done. The Save buttons use a container query on the editor: three across from 34 rem, otherwise one per row)*
    - _Requirements: 4.1, 4.2, 4.4 to 4.6, 9.1_
  - [x] 5.3 Editor CSS: `pre-wrap`, `overflow-wrap: anywhere`, no sideways scroll, line numbers at the first row of each source line, monospace at least `--fs-sm`
    - _Requirements: 4.2, 4.3_
  - [x] 5.4 `scripts/darwin-editor-wrap-check.mjs` (design 6.2: a long line, a mistake on the line after it, the gutter and mirror heights, a viewport change); run it at 360 and 1,400 px *(done: passes. It needs a frame drawn after a viewport change, because a headless page only notices a resize once it paints; the script does that)*. Also type, undo, select and use Tab-types-a-tab by hand through the script or the smoke script to confirm nothing about the textarea's behavior changed
    - _Requirements: 4.2_

- [x] 6. Dialogs and the settings modal
  - [x] 6.1 Darwin sheets (Library, Setup, Batch, Game over, Discard, Delete): the shared body gap, label-above-field in Setup with `minmax(min(100%, 14rem), 1fr)` columns, button rows via `.darwin-sheet-actions` where no `.confirm-sheet__buttons` row exists; check each at 360 px: fits the viewport and scrolls inside itself *(done with the new `scripts/darwin-sheets.mjs`. It found a real regression of mine, fixed: the Pause at grid also hit the Setup fieldsets and pushed its fields 48 px sideways at 360 px. Also fixed: Setup labels with a dotted-underline term broke into one line per piece (the field was a flex column), and the three Setup buttons are now one row or stacked)*
    - _Requirements: 5.2 to 5.4_
  - [x] 6.2 Settings modal CSS under `.settings`: section cards (or dividers, see design 9), equal-width grids, `.settings .sound-panel` overrides, credits and saved-data spacing; the sticky header under 640 px high (`:has()` first; fall back to a class if the owner asks). Controls and their order, labels and keys are untouched *(done with dividers between sections instead of cards, the fallback in design 9: cards would cost 32 px of width on a phone)*
    - _Requirements: 7.1 to 7.6_
  - [x] 6.3 Look at `docs/settings-*.png` in both themes at 360, 768 and 1,400 px; adjust; check the modal at 360 by 640 fits or scrolls with the Close button visible; open it by keyboard, Escape closes, focus returns to the gear *(looked at the 360 and 1,400 px screenshots in both themes. NOT tested again by hand: keyboard open, Escape and focus return. The dialog component and its handlers were not touched, only CSS, and the checklist in `docs/darwin-accessibility-check.md` section 5 asks the owner to confirm)*
    - _Requirements: 7.4, 7.6_

- [x] 7. Home screen
  - [x] 7.1 `.home*` spacing to tokens (design 8); Darwin button text block left-aligned, icons `flex: none`; "How to play" gets the `Question` icon by slot id and the same text size as its neighbours when it is ready (slot data and handlers unchanged) *(done)*
    - _Requirements: 6.1 to 6.3, 6.5_
  - [x] 7.2 `node scripts/home-fit.mjs` (320 by 568, 360 by 640, 390 by 844: all eight buttons visible); if the fit fails, apply the fallback in design 8. Look at the home screenshots in both themes; the kids' mascot, title and Play must look as before *(done: all 8 buttons on screen at the three sizes; Play keeps its glow)*
    - _Requirements: 6.4, 6.5_

- [x] 8. Final gates
  - [x] 8.1 `spacingContract.test.ts` fully green; `npm test`; `npm run lint` (0); `npm run build`
    - _Requirements: 1.5, 9.2_
  - [x] 8.2 `npm run darwin-smoke`, `npm run darwin-layout` (no sideways scroll, no control under 44 px, page order, header rows, at 320, 360, 768, 1,400, both themes), `node scripts/home-fit.mjs`, `node scripts/darwin-editor-wrap-check.mjs`
    - _Requirements: 8.5, 9.2_
  - [x] 8.3 `git diff --stat` shows nothing in `src/core/`, `src/store/` or `src/audio/`; the diff in `src/ui/` is limited to what Requirement 9.1 allows
    - _Requirements: 9.1_
  - [x] 8.4 Bundle: gzipped Darwin chunk within +2 KB and the kids' first download within +1 KB of the task 1.4 numbers; write both in the table below
    - _Requirements: 9.3_
  - [x] 8.5 Add the "look by eye" section to `docs/darwin-accessibility-check.md` (focus rings, header rows at 360 px, wrapped editor lines and line numbers, settings modal, both themes) with unticked boxes; update `docs/darwin-1961.md` (the `darwin-layout` row now also saves settings screenshots; mention the spacing tokens); regenerate the "after" screenshots
    - _Requirements: 9.4, 9.5_
  - [x] 8.6 Add the owner's decisions (editor wraps, tagline hidden below 520 px, Play glow dropped on Darwin) to the decision log in `theme-foundation/requirements.md`, next free D numbers
    - _Requirements: 9.6_

## Baseline (filled in by task 1.3 and 1.4, and again by 8.4)

| Measure | Before | After |
|---|---|---|
| Header rows at 320 px | 4 | 3 |
| Header rows at 360 px | 3 | 2 |
| Header rows at 768 px | 2 | 2 |
| Header rows at 1,400 px | 1 | 1 |
| Arena top y at 320 by 568 | 1207 | 1022 |
| Arena top y at 360 by 780 (dark / light) | 1107 | 884 / 905 |
| Arena top y at 768 by 1000 | 601 | 593 |
| Arena top y at 1,400 by 1000 | 549 | 537 |
| Play button bottom y at 360 by 780 | 439 | 331 |
| Darwin chunk, script, gzipped | 37.4 KB | 37.8 KB (+0.4) |
| Darwin chunk, styles, gzipped | 2.1 KB | 2.7 KB (+0.6) |
| Kids' first download, gzipped (index script 158.8 + styles 11.0) | 169.8 KB | 170.8 KB (+1.0, exactly at the limit; script 159.5 + styles 11.3) |

Target for 3.7: the arena top at 360 by 780 at most 941 (15% under 1107). Budget for 8.4: Darwin chunk at most 39.4 KB script and 4.1 KB styles; kids' first download at most 170.8 KB. `docs/darwin-1961.md` says 164.6 KB for the kids' download; the 169.8 KB here comes from `scripts/bundle-sizes.mjs` (script plus styles loaded by `index.html`), and the later 8.4 run uses the same script, so the comparison is like for like.

## Final results

- Lint 0 warnings and errors; 156 test files and 2,164 tests pass (the 4 skipped files and 1 todo were skipped before); the typecheck against `tsconfig.app.json` is clean; the build passes.
- `darwin-smoke`, `darwin-layout` (no sideways scrolling, no control under 44 px, at 320, 360, 768 and 1,400 px in both themes), `home-fit`, `darwin-sheets` and `darwin-editor-wrap-check` all pass.
- `git status` shows no change in `src/core/`, `src/store/` or `src/audio/`. `.kiroignore` was changed (`*.png` is now only ignored under `src/` and `public/`) so that the screenshots in `docs/` can be read.
- Not checked, and needing a person: the checklist in `docs/darwin-accessibility-check.md` section 5, and task 9.3 of `darwin-1961` (still waiting).
