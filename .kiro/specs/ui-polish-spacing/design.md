# Design: UI Polish and Spacing System

Spec: `requirements.md` in this folder. Everything here is CSS, class names, grouping wrappers and one small measuring routine in the editor. No engine, store or audio change.

## 1. What the code looks like today (facts the design depends on)

| Fact | Where | Consequence |
|---|---|---|
| `src/index.css` has colors, radii, shadows, `--touch`, `--gap` (8), `--fs-*`, no spacing scale | `:root` | Add `--space-*` there; `--gap` becomes `var(--space-2)`. |
| `darwin.css` is 752 lines, about 164 `px` literals, 0 spacing tokens | `src/ui/darwin/darwin.css` | Replace spacing literals with tokens (section 3). |
| `.nb-button` is `inline-flex` with `flex-direction: column`; `.darwin__header .nb-button` only sets `align-items` and `gap`, so Library and Setup show the icon above the label | `index.css:1266`, `darwin.css` | Header buttons get `flex-direction: row`. |
| Every Darwin dialog (Library, Setup, Batch, Game over, Discard, Delete, Go home) and the settings modal use the one `BottomSheet` frame (`.bottom-sheet`), which the kids' Levels sheet also uses | `src/ui/BottomSheet.tsx` | The frame is already consistent. Do not restyle it. Only the content inside differs. |
| `.nb-button`, `.bottom-sheet`, `.sound-panel`, `.icon-button` are shared with the kids' game | `index.css` | Do not change their values. Add scoped overrides under `.darwin`, `.home` or `.settings` instead (section 3.3). |
| The amber glow around Play in the dark theme is a theme decision (`index.css:1860`); the actual focus ring is `.nb-button:focus-visible` (4 px, `--color-focus`, 2 px offset) | `index.css` | Requirement 3.5 and 6.7 are about focus rings and about keeping the glow on home; the glow is dropped on the Darwin screen only (Q4, option b). |
| `.darwin__tab[aria-selected='true']` uses `color: var(--color-canvas)` on `--color-go`. In Bath Time that is cream on green, roughly 2:1 | `darwin.css` | Use `var(--on-bright)`, which the theme already defines for text on bright fills. |
| The editor is `<textarea wrap="off">` with `white-space: pre`, plus a separate gutter, one 21 px row per line, kept in step by copying `scrollTop` | `EditorPane.tsx`, `darwin.css` | Wrapping needs measured row heights (section 6). |
| `Controls` renders Play, Step, To next umpire call, To next control change, Restart, New game, Speed and the hint as one flat `.darwin__row` | `Playback.tsx:47` | Wrap in group `div`s without reordering (section 4). |
| Home "Darwin 1961" reuses `.home__daily` but its two-line subtitle inherits `text-align: center`, and the icon shrinks in the flex row | `HomeScreen.tsx`, `index.css` | Left-align the text block, `flex: none` on icons. |
| "How to play" is a `slots` entry (`id: 'tutorial'`) drawn as a text-only small button | `homeSlots.ts`, `.home__button--soon` | Add an icon by slot id in `HomeScreen`, same size as its neighbours. |
| Style tests read CSS as text (`src/ui/styleContract.test.ts`); contrast pairs live in `src/ui/theme/uiContrastPairs.ts` and are asserted in both themes by `uiContrast.test.ts` | | Follow both conventions for the new tests. |
| The settings modal sections are `Look`, `Sound`, `Motion`, `About`, `Saved data` (`src/ui/settings/sections.tsx`), each a component | | The sound section reuses `SoundSettingsPanel`, shared with the kids' header menu. Override its layout under `.settings`. |

I have **not seen the settings modal rendered**. Task 1 captures it before anything is changed; section 9 is a proposal that task 1's screenshots may adjust.

## 2. Principles

1. **One scale.** All gaps and paddings in the scoped rules come from `--space-*`.
2. **Alignment by structure, not by margins.** Rows are `grid` or `flex` containers with one `gap`; no per-item margins to nudge things.
3. **Groups, not piles.** Controls that belong together share a row and a height. A row never ends in one orphan button.
4. **Reading order equals tab order.** No visual reordering with `order` or grid areas that differs from the DOM. (The first idea, moving the sound and theme buttons up to row one of the header, would have broken this; rejected.)
5. **Scope by selector.** Shared rules keep their values. Changes live under `.darwin`, `.home`, `.settings`.
6. **Do not touch shared color tokens.** If a pair fails contrast, pick a different existing token in the scoped rule.

## 3. Spacing tokens

### 3.1 The scale

```css
:root {
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 24px;
  --space-6: 32px;
  --space-7: 48px;
  --space-8: 64px;
  --gap: var(--space-2);
}
```

### 3.2 How literals map (Requirement 1.6)

| Literal | Token | Change |
|---|---|---|
| 2, 4 | `--space-1` | up to +2 px |
| 6, 8 | `--space-2` | up to +2 px |
| 10, 12 | `--space-3` | up to +2 px |
| 14, 16, 18 | `--space-4` | up to +2 px / -2 px |
| 20, 24 | `--space-5` | up to +4 px / 0 |
| 32 | `--space-6` | 0 |

Rounding goes up at a tie, because the complaint is "too crowded". `em` values that follow the font (list indent `1.2em`, `1.4em`) stay. Border and outline widths (`1px`, `2px`, `3px`, `4px`) are not spacing and stay.

### 3.3 Scope of the rewrite

- `src/ui/darwin/darwin.css`: every rule.
- `src/index.css`: only rules whose selector starts with `.home`, `.nb-button.home__`, `.settings`, `.nb-button.settings-`. Not `.nb-button`, `.bottom-sheet`, `.sound-panel`, `.icon-button`.
- `.confirm-sheet__*` (used by Darwin dialogs and the kids' game): unchanged values; Darwin-only needs are met with `.darwin ...` or `.setup/.library` rules.

### 3.4 The test (`src/ui/spacingContract.test.ts`)

Reads `darwin.css` and `index.css` as text, using the same flat-rule regex as `styleContract.test.ts`, and:

1. In `darwin.css`, and in the `index.css` rules listed in 3.3, fails on any `padding*`, `margin*`, `gap`, `row-gap`, `column-gap` declaration that contains a `px` literal other than `0`, unless the value is inside `calc()` with a `var(--space-*)`. It prints `file:line selector: declaration`.
2. Fails if any `var(--space-N)` is used in the three sheets but not defined in `:root`.
3. Fails if `--gap` is not `var(--space-2)`.
4. Fails if the `:root` scale is not 4-pixel steps in order (guards a typo like `--space-3: 11px`).

The ordinary `index.css` rules outside 3.3 are skipped by selector prefix, so the rest of the app is not forced to migrate.

## 4. Darwin header

DOM order stays: Home, title, tagline, then one wrapper `div.darwin__actions` holding Library, Setup and `.darwin__toggles` (sound, theme). The wrapper is the only markup change; it keeps those three together wherever the header wraps, and the order of the controls is the same as before.

```css
.darwin__header { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3);
                  padding: var(--space-3) var(--space-4) var(--space-2); }
.darwin__title   { flex: 1 1 auto; }                 /* below 520 px: fills row one, so the actions start row two */
.darwin__tagline { display: none; }                  /* below 520 px, owner decision Q2 */
.darwin__actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); flex: 1 1 100%; }
.darwin__toggles { margin-left: auto; }              /* Library and Setup left, sound and theme right */
.darwin__header .nb-button { flex-direction: row; min-height: var(--touch); padding-inline: var(--space-3); gap: var(--space-2); }
@media (min-width: 520px)  { .darwin__title { flex: 0 0 auto; } .darwin__tagline { display: block; flex: 1 1 14rem; }
                             .darwin__actions { flex: 0 0 auto; margin-left: auto; } .darwin__toggles { margin-left: 0; } }
@media (min-width: 1000px) { .darwin__actions { flex-wrap: nowrap; } }
```

Sizes: Home 56 + title about 150 + tagline basis 224 + actions about 330 = about 800 px with gaps, so below 1,000 px the actions wrap under the tagline to the right (row two), and from about 1,000 px everything fits one row. At 360 px the actions are about 320 px wide (Library about 106, Setup about 94, the two icon buttons about 104) against 328 px of room; at 320 px they do not fit and the toggles take a third row (Requirement 2.1 allows it). The layout check reports the row count, so this is measured, not assumed.
## 5. Game panel and controls

### 5.1 Markup (no reordering, no prop or handler change)

```tsx
<div className="darwin__controls" role="group" aria-label="Playback">
  <div className="darwin__group darwin__group--transport"> Play, Step </div>
  <div className="darwin__group darwin__group--jump">      To next umpire call, To next control change </div>
  <div className="darwin__group darwin__group--game">      Restart, New game </div>
  <div className="darwin__speed"> <label>Speed <select/></label> <span className="darwin__hint">Space plays or pauses.</span> </div>
</div>
```

The DOM order of the buttons is exactly today's. The existing `darwin__row darwin__controls` classes are replaced by the new ones.

### 5.2 Layout

```css
.darwin__controls { display: grid; gap: var(--space-3); }
.darwin__group    { display: grid; gap: var(--space-2); grid-auto-flow: column; grid-auto-columns: 1fr; }
.darwin__group--transport { grid-template-columns: 2fr 1fr; }          /* Play larger */
.darwin__group .nb-button { width: 100%; text-align: center; }
.darwin__speed    { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: var(--space-2) var(--space-3); }
.darwin__speed .darwin__hint { grid-column: 1 / -1; }
@media (min-width: 640px) {
  .darwin__controls { grid-template-columns: repeat(3, auto) minmax(0, 1fr); align-items: stretch; }  /* groups side by side */
}
```

- **Compact (360):** Transport (Play 2/3, Step 1/3), Jump (two equal buttons, text may wrap to two lines, both rows equally tall because they share a grid row), Game (two equal), Speed with the hint under it. Four short rows instead of the ragged nine.
- **Medium (768) and wide (1,400):** the three button groups sit on one row and Speed takes the rest, or on two rows if the panel is too narrow. A group never splits, so no orphan appears: a group is the unit that wraps.
- Equal heights inside a group come from the grid row. Play keeps `nb-button--go` (80 px). Step, Restart and the rest keep `--touch`.
- The hint uses `--fs-sm` and `--color-ink` (not `--color-ink-soft`) wherever the contrast test shows `ink-soft` below 4.5:1 on `--color-surface` in either theme; otherwise it keeps `ink-soft`.

### 5.3 Instruction row and Pause at

- `.darwin__timeline` keeps its three columns (label, slider, value). Below 640 px it becomes label + value on one line over the slider, so the long "151 of 151 (limit 2,000,000)" does not squeeze the slider.
- `.darwin__fieldset` becomes `display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: var(--space-1) var(--space-3); padding: var(--space-2) var(--space-3) var(--space-3)`. Two columns at 360, one row of four at 768 and wider. Each `.darwin__check` stays 44 px tall.

### 5.4 Focus rings

A single rule block gives the same ring to everything that does not use `.nb-button`:

```css
.darwin :is(select, input, textarea, summary, a, [role='tab'], .darwin__event, .editor__error):focus-visible {
  outline: 4px solid var(--color-focus); outline-offset: 2px;
}
```

The existing separate rules (tabs, log events with `3px` and `-3px`, the editor `-4px`) are folded into it. The editor box keeps its inside offset (`-4px`) because the box is clipped by `overflow: hidden`; that is the one exception and is noted in a comment. Q4 (decided, owner: option b): the Play glow is dropped on the Darwin screen with a scoped override, `html[data-theme='spooky-dark'] .darwin .nb-button--go:not(:active) { box-shadow: var(--shadow); }`. The theme prefix is needed to out-rank the theme's own rule. It does not touch the home screen or the kids' game.

## 6. Program tab and the editor

### 6.1 Fields

```tsx
<div className="editor__fields">
  <label className="editor__field"><span>Program</span><select/></label>
  <label className="editor__field"><span>Name</span><input/></label>
</div>
```

`.editor__fields` is `display: grid; gap: var(--space-3)`. Below 640 px one column. From 640 px: `grid-template-columns: minmax(0, 1fr) minmax(0, 1fr)`. The name input loses `width: 18ch` and fills its cell (`width: 100%`), so it shows at least 16 characters at every width the tab is shown. Labels sit above the fields at every width (one rule, less jumping).

### 6.2 Wrapping the code and keeping the line numbers level

CSS change: remove `wrap="off"` from the textarea; `.editor__text { white-space: pre-wrap; overflow-wrap: anywhere; overflow-x: hidden; overflow-y: auto; }`.

Problem: the gutter has one 21 px row per source line, so it falls out of step as soon as a line wraps. Solution: measure, do not predict.

- A hidden **mirror**, a `div` inside `.editor__box` with `aria-hidden`, `visibility: hidden`, `position: absolute`, the same font, size, line height, `tab-size`, `white-space: pre-wrap`, `overflow-wrap: anywhere`, `box-sizing: border-box` and horizontal padding as the textarea, and a **width equal to `textarea.clientWidth`**. It holds one child `div` per source line (an empty line holds a zero-width space so it keeps one row).
- After each text change, and when the textarea's size changes (a `ResizeObserver` on it, which also fires when a vertical scrollbar appears and narrows it), a layout effect reads each child's `offsetHeight`, turns the heights into row counts, and stores them in state if they changed.
- Gutter row `n` gets `style={{ height: rows[n] * 21 }}`. The number and the error "!" are at the top of that row, so they sit beside the first visual row. Continuation rows are blank by construction.
- The gutter still follows `scrollTop`. Both scroll containers have the same total height because the row heights add up to the mirror's.

Pure part, so it has a unit test (`src/ui/darwin/editorRows.ts`):

```ts
/** One entry per source line: how many visual rows it takes, at least 1. */
export function rowCounts(heights: readonly number[], lineHeight: number): number[];
export function sameRows(a: readonly number[], b: readonly number[]): boolean;
```

Tests: heights of exactly 1, 2 and 3 rows; a fractional height (20.9 px) rounds to 1; zero or negative gives 1; `sameRows` for equal and different lengths.

The DOM part is checked in a browser by `scripts/darwin-editor-wrap-check.mjs` (new): at 360 px, type a 200-character line between two short ones and a mistake on the line after it; assert (a) no horizontal scroll inside the editor, (b) the gutter's total height equals the textarea's `scrollHeight`, (c) the gutter number of the line after the long one has the same `top` as that line's first row (read from the mirror), (d) the "!" row is the mistaken line, (e) resizing the viewport to 1,400 px re-measures.

Cost: one extra element per source line, measured on each change. The editor is limited to a few hundred lines, so this is cheap. The text change is already debounced (150 ms) for assembly; the measuring runs on the raw text so the numbers do not lag behind typing.

Risks and answers: a font that is not yet loaded changes widths after the first measure (the `ResizeObserver` fires on the mirror's size change too if it is observed; observe both). `tab-size: 8` matches in the mirror because it copies the same class. Safari handles `overflow-wrap: anywhere` in textareas since 15.4; older versions fall back to `break-word`, which only differs when a single long word has no space, and the mirror uses the same declaration, so numbers still line up.

### 6.3 The rest of the tab

- Checkbox "Tab key types a tab ...": `.darwin__check` with `align-items: flex-start` so the box stays at the first line when the text wraps; text keeps its words together (`text-wrap: pretty`, ignored where unsupported).
- Status line, error list and the strip preview: one `gap: var(--space-3)` in `.editor` (replaces `10px`), with error buttons at 44 px.
- Buttons row: `.editor__actions { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: var(--space-2); }` and `.nb-button { width: 100% }` inside. Three equal buttons in one row where they fit, otherwise one per row. Order and labels unchanged.
- The selected tab uses `color: var(--on-bright)`.

## 7. Other Darwin panels and dialogs

- `.darwin__panel`: padding `--space-4` (`--space-3` below 560 px, as today's 10 px), gap `--space-3`. The `<h2>` gets the same margin as the Program panel's tabs row.
- `.library`, `.setup`, and the Batch sheet body: one rule, `display: flex; flex-direction: column; gap: var(--space-4)`.
- `.setup__field`: label above the control, gap `--space-1`, `min-width: 0` (the `220px` minimum is replaced by `minmax(min(100%, 14rem), 1fr)` on a grid so fields wrap without overflow at 360 px).
- Dialog button rows: `.confirm-sheet__buttons` already exists and is used by Darwin and the kids' game. Darwin sheets add `.darwin-sheet-actions` (right-aligned, `gap: var(--space-2)`, wrapping to full-width buttons below 480 px) on rows that are not already `.confirm-sheet__buttons`. No new component.
- `.darwin__event` (log rows) and `.darwin__table`, `.darwin__source`: padding in tokens, `line-height: 1.45`.
- Inputs and selects: one rule for `.darwin :is(select, input:not([type='checkbox'], [type='range'])) { min-height: 44px; padding: var(--space-1) var(--space-2); }`, replacing the three copies today.

## 8. Home screen

All in `src/index.css` under `.home*` and in `HomeScreen.tsx`.

- Row gaps: `.home__actions`, `.home__secondary` and `.home__more` all `gap: var(--space-3)` (today 12, 12, 8).
- Darwin button: `.home__daily-text { display: flex; flex-direction: column; align-items: flex-start; text-align: left; }` and `.home__button > svg { flex: none; }`. The subtitle gets `--fs-sm`. The icon is 26 px like "Today's puzzle" (and now actually 26 px, since it no longer shrinks).
- How to play: `HomeScreen` maps the slot id to an icon (`tutorial` to `Question` from `@phosphor-icons/react`), rendered before the label at 26 px. The slot data is unchanged. `.home__button--soon` stops using `font-size: var(--fs-sm)` for ready slots (`:not(.home__button--not-ready)`), so it matches Campaign and Sandbox at `--fs-md`. Not-ready slots keep their dashed look and small text.
- The kids' mascot, title and Play button keep their values; only the three gaps above change.
- Fit check: `scripts/home-fit.mjs` at 320 by 568 is the guard for the 8 to 12 px change in `.home__more`. If it fails, the `max-height: 600px` block (already there) takes `--space-2` for the gaps.

## 9. Settings modal (proposal, to be confirmed with the task 1 screenshots)

The frame is `BottomSheet` (unchanged). The content:

- `.settings`: `gap: var(--space-5)`.
- `.settings__section`: a card: `padding: var(--space-4); border: var(--border); border-radius: var(--radius-md); background: var(--color-surface);` with `gap: var(--space-3)`. Contrast of ink on `--color-surface` is already covered by the existing pairs.
- Choice cards (`.settings-radios`): equal-width grid, `gap: var(--space-3)`, each card `min-height: 72px` as today.
- Sound section (`.settings .sound-panel`): `gap: var(--space-3)`; volume steps `gap: var(--space-2)` with `min-height: var(--touch)`; switches full width with `.sound-panel__state` at the right, as now. These are overrides under `.settings`, so the kids' header sound menu keeps its spacing.
- About credits: `gap: var(--space-2)`, `--fs-sm` role text kept at `--fs-sm` minimum, contrast on `--color-surface`.
- Saved data: the hold-to-reset button keeps its size; the note above it uses `--fs-md`.
- At 360 by 640: the sheet already scrolls inside (`overflow-y: auto`, `max-height`); the header with the Close button becomes `position: sticky; top: calc(-1 * var(--space-4)); background: var(--color-canvas)` so it stays visible. (This is a `.settings`-scoped rule through `:has()`-free markup: `SettingsSheet` passes no extra class, so the sticky header uses `.bottom-sheet:has(.settings) .bottom-sheet__header`. `:has()` is supported by every browser the app targets; if the owner needs an older one, the fallback is an extra class on `BottomSheet`'s dialog, a one-prop change.)

**Refinements after seeing the baseline screenshots (task 1.3):**

- The sheet title and the section headings are the same size today, so nothing leads. The sheet title (`.bottom-sheet__title`) is shared, so it is not changed; section headings under `.settings` drop to `--fs-md` with `font-weight: 900`, which makes the title the larger one without touching the frame.
- The Light row has three cards and a square preview tile. At 360 px the four equal columns leave "Normal" touching its card edge. Under `.settings`, that row becomes `grid-template-columns: repeat(3, minmax(0, 1fr)) var(--touch)` with the tile at the touch size, which gives each card about 78 px.
- The credits list is dense: each entry gets `gap: var(--space-1)` inside and `--space-3` between entries, and the "Credits" subheading gets `--space-2` above it.

If the screenshot shows the cards are heavier than the rest, section cards are replaced by a divider line (`border-top`) and `--space-4` gaps; this is decided in task 6 by looking at both themes.

## 10. Both themes, contrast, motion, touch

- No new color token. Uses `--color-surface`, `--color-surface2`, `--color-ink`, `--color-ink-soft`, `--on-bright`, `--color-border`, `--color-focus`.
- Contrast pairs to add to `uiContrastPairs.ts` (asserted in both themes by the existing test): `ink-soft` on `surface` (hints), `ink-soft` on `surface2` (gutter), `ink` on `surface2` (editor text), `danger` on `surface` (error list), `on-bright` on `go` (selected tab), `ink` on `surface3` (intro card). A failing pair is fixed in the scoped rule by choosing another existing token (principle 6).
- This spec adds no animation, so `prefers-reduced-motion` needs no change.
- Coarse pointers: `.darwin .nb-button { min-height: var(--touch) }` already follows the media query that sets `--touch`; neighbouring controls are at least `--space-2` apart through the group gaps.
- `320 px`: the layout script adds 320 by 568 to its widths (and `home-fit` already covers the home screen there).

## 11. Verification

| What | How |
|---|---|
| Spacing tokens used everywhere in scope | `spacingContract.test.ts` (3.4) |
| Contrast, both themes | extended `uiContrast.test.ts` pairs |
| Editor row helper | `editorRows.test.ts` |
| Editor wrap in a real browser | `scripts/darwin-editor-wrap-check.mjs` (6.2) |
| No sideways scroll, controls at least 44 px, page order, header rows, arena top y, at 320, 360, 768, 1,400 in both themes | `npm run darwin-layout` (extended: header row count, arena top y, settings modal screenshot, 320 width) |
| Home buttons on screen on small phones | `scripts/home-fit.mjs` |
| Game still plays, controls, log, editor, Library, Setup, Back | `npm run darwin-smoke` |
| Nothing but UI changed | `git diff --stat` shows no file in `src/core/`, `src/store/`, `src/audio/` |
| Bundle | `npm run build`; compare gzipped sizes with `docs/darwin-1961.md` |
| Everything else | `npm test`, `npm run lint` |

"Before" screenshots are copied to `docs/ui-polish-before/` in task 1, with a "before" run of the extended layout script so the arena-top number has a baseline.

## 12. Risks

| Risk | Answer |
|---|---|
| A token change shifts a shared rule and changes the kids' game | Shared rules are not edited (3.3); the spacing test only covers the listed rules; `home-fit` guards the home. |
| Grouping wrappers break the keyboard order or the smoke script's selectors | DOM order is unchanged; the smoke script finds buttons by text. Run it after the markup task. |
| The wrapped editor drifts from its gutter | Measured, not predicted; browser check script (6.2). |
| The settings modal proposal looks heavy | Decide in task 6 from screenshots; one fallback written above. |
| Spacing rounding up (10 to 12, 14 to 16) makes the screen taller | Measured by the arena-top number; if it grows, tightening goes in the group gaps, not in touch targets. |
| `:has()` for the sticky settings header | See section 9 for the fallback. |

## 13. Requirement coverage

| Req | Where |
|---|---|
| 1 | 3, 11 |
| 2 | 4 |
| 3 | 5 |
| 4 | 6 |
| 5 | 7 |
| 6 | 8 |
| 7 | 9 |
| 8 | 10 |
| 9 | 11, 12 |

## 14. What changed while building it

- **Settings sections use dividers, not cards** (section 9's fallback), to keep the width on phones. Section headings are `--fs-md`; the Light row's preview tile is `4rem`.
- **Play is as tall as the other buttons** on the Darwin screen (`--touch`), instead of 80 px; its green fill and 2:1 width carry it.
- **The header has an actions wrapper** and the tagline and one-row breakpoints are 520 px and 1,000 px (not 768 px), because the tagline needs about 220 px.
- **One shared field rule** for `select` and text inputs on the Darwin screen replaced three copies, after the Speed select lost its styling when it left `.darwin__row`.
- **The Pause at grid is scoped** to `.darwin__fieldset--choices`; Setup's fieldsets keep wrapping flex. `.setup__field` is a block, so labels with a dotted term stay in one line.
- **The error text color** is a 60% mix of `--color-danger` and `--color-ink` (Bath time was 3.9:1), mirrored in `DARWIN_ERROR_MIX`.
- **The editor's Save buttons** use a container query (three across from 34 rem) so they never leave one button alone on a row.
