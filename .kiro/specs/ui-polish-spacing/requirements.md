# Requirements: UI Polish and Spacing System (Darwin 1961, home screen, settings modal)

## Introduction

The Darwin 1961 screen, the home screen and the settings modal look crowded and uneven. The owner's words: "everything looks off, too crowded". This spec fixes how they look and how they lay out. It is a **visual-only** change: CSS, class names and the markup needed to lay things out. No game logic, no engine, no store behavior changes.

Task 11 of `darwin-1961` already named this spec ("make the UI consistent across the game"). Scope was decided with the owner: **Darwin 1961 screen, home screen and settings modal only.** The kids' game screen (board, dock, belt, toybox) is not touched.

### What the screenshots show today

Seen in `docs/darwin-layout-*.png` and `docs/darwin-home-390x844.png`:

Darwin screen
- **360 px, header:** the header wraps into three rows (home, title and Library; Setup alone; sound and theme), and the tagline wraps under them. Buttons of different sizes sit in uneven rows.
- **360 px, Game panel:** nine controls stack in a ragged column with different widths. The arena is far below the fold. The Play button's focus ring is a muddy orange-brown that looks like a stain next to the purple outlines.
- **768 px:** Play, Step, "To next umpire call" and "To next control change" fill one row. Restart, New game, Speed and its hint fill the next. Neither row has a clear grouping, and the hint "Space plays or pauses." floats at the end.
- **1,400 px, Program tab:** code lines are cut off on the right with no visible way to scroll, the Name field shows only "My proc", and the Program picker and Name field are squeezed together on one line. Save and "Save and play as species 1" have different heights and widths.
- **Hint and caption text** (grey on the panel color) is small and low contrast next to the body text.
- Spacing values (`4px`, `8px`, `10px`, `12px`, `14px`, `16px`, `24px`, and more) are picked one by one. `src/ui/darwin/darwin.css` has about 164 hard-coded `px` values and uses no spacing token.

Home screen
- The "Darwin 1961" button has a small icon, a left-aligned title and a centered two-line subtitle. The other buttons center their content. It is the only button where text and icon do not line up.
- "How to play" has no icon and smaller text than its neighbours.
- The vertical gaps between the button rows are not the same.

Settings modal: there is no screenshot of it yet (Requirement 1.4 adds one).

### What exists already

`src/index.css` defines colors, radii, shadows, `--touch`, `--gap` (8 px), `--fs-sm` to `--fs-xl`, and transition timings. It has **no spacing scale**.

### Out of scope

- Anything in `src/core/`, `src/store/` and `src/audio/`. No behavior change anywhere. No new features, no removed features.
- The kids' game screen, Campaign, Daily, Tutorial and the level buttons.
- The Manual's text, the preset programs, the arena drawing code (`arena/`), the species glyphs.
- New runtime dependencies. Final art.
- Migrating the rest of the app to spacing tokens (a later spec, if wanted).

Project rules apply: strict TypeScript with no `any`; the R3F and animejs rules are unaffected because this spec touches no 3D code.

## Glossary

- **Spacing scale**: a short list of CSS custom properties (`--space-1` to `--space-8`) in `src/index.css`, all multiples of 4 px, used for padding, margin and gap.
- **Hard-coded spacing**: a `px`, `rem` or `em` literal used for padding, margin or gap in a stylesheet instead of a token.
- **Layout check**: `npm run build && npm run darwin-layout`. It checks sideways scrolling, controls under 44 px and page order at 360, 768 and 1,400 px in both themes, and saves screenshots.
- **Both themes**: Spooky Toybox (dark, `spooky-dark`) and Bath Time (light, `bath-light`).
- **Compact width**: 360 px wide, the narrowest supported phone. **Medium width**: 768 px. **Wide**: 1,400 px.
- **Control group**: a set of controls that belong together and sit in one row or one block (for example the transport buttons Play, Step, Restart).

## Requirements

### Requirement 1: Shared spacing scale

**User story:** As the person who maintains the styles, I want one spacing scale, so that gaps look the same everywhere and one value change moves a whole screen.

#### Acceptance criteria

1. `src/index.css` SHALL define the spacing scale as custom properties on `:root`: `--space-1` 4 px, `--space-2` 8 px, `--space-3` 12 px, `--space-4` 16 px, `--space-5` 24 px, `--space-6` 32 px, `--space-7` 48 px, `--space-8` 64 px. The existing `--gap` SHALL stay and SHALL equal `var(--space-2)`.
2. `src/ui/darwin/darwin.css` SHALL use spacing tokens for every `padding`, `margin`, `gap`, `row-gap` and `column-gap` value. The only allowed literals are `0`, `auto`, `1px` or `2px` for borders and outlines, values derived from a token with `calc()`, and `em` values that need to follow the font size (for example the indent of a list).
3. The home screen rules (`.home*` in `src/index.css`) and the settings modal rules SHALL meet the same rule as criterion 2.
4. `scripts/darwin-layout.mjs` SHALL also open the settings modal from the home screen and save a screenshot of it at 360, 768 and 1,400 px in both themes (`docs/settings-<width>-<theme>.png`). `.kiroignore` already allows reading `docs/`.
5. A unit test SHALL read the three stylesheets as text and fail if criterion 2 or 3 is broken, and SHALL fail if a `--space-*` token is used but not defined. It SHALL list the offending line numbers.
6. Visual spacing that does not follow a 4 px step SHALL be moved to the nearest step. A change of more than 4 px on any single gap is allowed only if the screenshots show a reason (listed in the design).

### Requirement 2: Darwin header

**User story:** As a player on a phone, I want the header to use one row, so that the game starts higher on the screen.

#### Acceptance criteria

1. From 360 up to 519 px the header SHALL be two rows, in DOM order: row one has Home and the title; row two has Library and Setup at the left and the sound and theme buttons at the right. At 320 px, where the four controls do not fit one row, the buttons MAY take a third row. The tagline SHALL be hidden below 520 px (owner decision). The header SHALL NOT be more than two rows at any width from 360 px up.
2. From 520 to 999 px the header SHALL be two rows: row one has Home, the title and the tagline; row two has the buttons at the right. From 1,000 px up it SHALL be one row. The visual order SHALL match the tab order at every width. (The tagline needs about 220 px to read in two lines, so one row at 768 px is not possible without cutting it.)
3. Header buttons SHALL have one height. The text buttons (Library, Setup) SHALL match each other in size and the icon buttons SHALL match each other in size.
4. Every header control SHALL keep an accessible name, a focus ring and a tap area of at least 44 px (the layout check must still pass).

### Requirement 3: Game panel and playback controls

**User story:** As a player, I want the playback controls grouped and aligned, so that I find Play, Step and Restart without hunting.

#### Acceptance criteria

1. The controls SHALL be arranged in control groups that follow the current DOM order, so the tab order does not change: **Transport** (Play, Step), **Jump** (To next umpire call, To next control change), **Game** (Restart, New game) and **Speed** (the speed select with its label and the "Space plays or pauses." hint). "Change setup" stays beside the "Next game: ..." line.
2. At compact width, Transport SHALL be a single row with Play taking the larger share. Jump and Game SHALL each be one row with equal widths; button text MAY wrap to two lines, and the buttons in a row SHALL be equally tall. No row SHALL end with a single orphaned button.
3. At medium and wide widths, groups SHALL sit side by side or on their own row with the same gap between them. No group SHALL wrap in a way that leaves one button alone on a row.
4. Play SHALL be the most prominent control. Step and Restart SHALL be secondary and share one height. Buttons in the same group SHALL have the same height.
5. Every focusable control on the Darwin screen SHALL show the same focus ring as `.nb-button:focus-visible` (4 px, `--color-focus`, 2 px offset) in both themes, including the tabs, selects, inputs, checkboxes, log rows and the editor box. Today the log rows use 3 px with a negative offset; they SHALL be aligned.
6. The hint text SHALL sit next to the Speed group with consistent spacing, SHALL use `--fs-sm` or larger, and SHALL meet WCAG AA contrast (4.5:1) in both themes.
7. At compact width the controls block (from the "Game" heading to the arena) SHALL be at least 15% shorter than today at 360 by 780 px, measured by the layout check as the y position of the arena's top edge, before and after. Play and Step SHALL be visible without scrolling.
8. The Instruction slider row SHALL show its label, the slider and the "151 of 151 (limit 2,000,000)" value without wrapping at medium and wide widths. At compact width the value MAY go under the slider.
9. The "Pause at" box SHALL have the same inner spacing as the other panels, and its four checkboxes SHALL align in a grid (two by two at compact width, one row at medium width and wider), each with a tap area of at least 44 px.

### Requirement 4: Program tab (editor)

**User story:** As a player writing a program, I want to read my whole line of code and use the fields comfortably.

#### Acceptance criteria

1. The Program picker and the Name field SHALL each have a visible label, and SHALL have enough width to show a typical name (at least 16 characters) at medium and wide widths. At compact width they SHALL stack, one per row.
2. Long code lines SHALL wrap inside the editor box (owner decision); the editor SHALL NOT scroll sideways. Each source line SHALL keep exactly one line number, shown at its first visual row, and every error marker (the "!" on a line number) SHALL stay level with its source line, including after a wrapped line, while typing, and while scrolling. Continuation rows SHALL have no number. Cursor, selection, undo and the Tab-key behavior SHALL work as they do now.
3. The editor box SHALL keep a monospace font of at least `--fs-sm`, and its colors SHALL meet AA contrast in both themes (already tested for the arena; the editor is added to that test).
4. Save, "Save as a new program" and "Save and play as species 1" SHALL share one height. They SHALL sit in one row if they fit, otherwise each takes the full width. Their order and labels SHALL NOT change.
5. Error lines, the size line ("Size 39 of 100 ...") and the entry-point legend SHALL have the same spacing between them, and SHALL not overlap the editor at any width.
6. The "Tab key types a tab" checkbox row SHALL have a tap area of at least 44 px and its text SHALL not wrap onto an orphan word on a wide screen.

### Requirement 5: Other Darwin panels and sheets

**User story:** As a player, I want every Darwin panel and dialog to look like it belongs to the same screen.

#### Acceptance criteria

1. The Manual, Library, Setup, Batch, Discard-changes and intro card SHALL use the spacing tokens and the same panel padding, the same heading sizes and the same button sizes as the Game and Program panels.
2. Every dialog (Library, Setup, Batch, Discard changes, Go home) SHALL have the same corner radius, border, header row (title left, close button right), inner padding and button row (actions right-aligned at medium width, full width at compact width).
3. Form fields in the Setup sheet SHALL have labels above or beside their inputs consistently, with the same gap between label and field everywhere.
4. At compact width, a sheet SHALL fit inside the viewport height and scroll inside itself, never beyond the screen.
5. The event log, the numbers table and the "Details as text" areas SHALL have consistent padding and a readable line height (at least 1.4).

### Requirement 6: Home screen

**User story:** As a player, I want the home buttons to look like one family.

#### Acceptance criteria

1. The "Darwin 1961" button SHALL lay out like the other wide home buttons: icon at the left, title and subtitle together as one left-aligned block, vertically centered, with the same padding and the same icon size as "Today's puzzle". The subtitle SHALL use `--fs-sm` or larger.
2. "How to play" SHALL have an icon and the same text size and weight as the other buttons.
3. The vertical gap between button rows and between the two half-width buttons SHALL be the same token.
4. At 320 by 568, 360 by 640 and 390 by 844, all eight home buttons SHALL still be visible without scrolling (`scripts/home-fit.mjs` must pass).
5. The home screen for the kids (mascot, title, Play) SHALL look the same as now apart from spacing token changes of at most 4 px. Play SHALL keep its size and color.
6. Every home button SHALL show the same focus ring as Requirement 3.5.
7. The amber glow around Play in the dark theme is a decision of `theme-foundation` (Play is the most prominent control, shared with the kids' game), not a focus ring. It SHALL stay on the home screen. On the Darwin screen the glow SHALL NOT be drawn (owner decision Q4): Play is carried by its green fill and larger size, and the rule SHALL be scoped to `.darwin` so the kids' game is unchanged.

### Requirement 7: Settings modal

**User story:** As a player, I want the settings modal to be clean and easy to scan.

#### Acceptance criteria

1. The modal (`src/ui/settings/SettingsSheet.tsx` and the sound panel it uses) SHALL group its controls into sections with a heading each, the same spacing between sections, and the same spacing between a label and its control.
2. Each section SHALL be a block with its heading and its controls on one grid: choice cards (Look, Motion) in an equal-width grid, the volume steps in three equal columns, and switches as full-width rows with the state at the right. The inner gap SHALL be the same token in every section. Each control SHALL have a tap area of at least 48 px (56 px on coarse pointers, `--touch`).
3. The modal SHALL have the dialog look defined in Requirement 5.2 (radius, border, header row with close button, padding).
4. At 360 by 640 the modal SHALL fit the viewport, or scroll inside itself with its header and close button staying visible.
5. Text SHALL be at least `--fs-sm`, and the contrast SHALL meet AA in both themes.
6. Every control SHALL keep its current behavior, label, order and keyboard behavior (focus goes into the modal, Escape closes it, focus returns to the gear).

### Requirement 8: Both themes, motion and touch

**User story:** As a player, I want the polish to hold in both themes and on touch screens.

#### Acceptance criteria

1. Every change SHALL look correct in Spooky Toybox and in Bath Time. Colors SHALL come from existing tokens. New color tokens SHALL be added to both themes or to neither.
2. Text and control contrast SHALL meet WCAG AA (4.5:1 for text, 3:1 for control borders and focus rings) in both themes. The existing contrast tests SHALL continue to pass and SHALL be extended to the new or changed pairs.
3. Any new transition SHALL use `--t-fast` or `--t-med` and SHALL be turned off under `prefers-reduced-motion: reduce`.
4. At coarse pointers, every control SHALL be at least `--touch` (48 px as defined for coarse pointers) high, with at least `--space-2` between neighbouring controls.
5. The Darwin screen SHALL have no sideways scrolling at 320, 360, 768 and 1,400 px, except inside the editor box and the arena where the design says so.

### Requirement 9: No behavior change, and gates

**User story:** As the owner, I want proof that nothing but the look changed.

#### Acceptance criteria

1. The diff SHALL NOT change any file in `src/core/`, `src/store/` or `src/audio/`. Changes in `src/ui/` SHALL be limited to class names, wrapper elements for grouping, icons for the home button, `aria` attributes that are needed for the new groups, and the measuring code that keeps the editor's line numbers level with wrapped lines (Requirement 4.2). No handler, prop contract or text of a control SHALL change, except the added icon for "How to play".
2. `npm test`, `npm run lint` (0 warnings and errors) and `npm run build` SHALL pass. `npm run darwin-smoke`, `npm run darwin-layout` and `scripts/home-fit.mjs` SHALL pass.
3. The Darwin chunk SHALL stay within +2 KB gzipped of the sizes recorded in `docs/darwin-1961.md` (37 KB script, 2 KB styles), and the kids' first download SHALL not grow by more than 1 KB gzipped. The result SHALL be written in the final task.
4. Before and after screenshots SHALL be saved: the "before" set is the current `docs/darwin-layout-*.png` and `docs/darwin-home-*.png`, copied to `docs/ui-polish-before/` first. The "after" set is regenerated by the scripts.
5. `docs/darwin-accessibility-check.md` SHALL get a short section for what to look at by eye after this spec (focus rings, header rows at 360 px, editor scrolling, settings modal), to be ticked by the owner. The agent SHALL NOT tick any box that needs a person.
6. The decision log (if the owner decides something during the work) SHALL be added to `theme-foundation/requirements.md` in the existing D-number style.

## Decisions and open questions for the design

- **Q1 (decided, owner): the editor wraps long lines.** Risk: the editor is a `<textarea wrap="off">` with a separate gutter synced by `scrollTop`, one fixed-height row per number. Wrapping breaks that. The design SHALL choose how to measure wrapped line heights (for example a hidden mirror element with the same font and width, read on input and on resize) and SHALL cover it with a test where the measuring is a pure function, and a browser check.
- **Q2 (decided, owner): the tagline is hidden below 520 px.**
- **Q3 (open): the settings modal's controls.** The design reads `SettingsSheet.tsx` and lists them before choosing sections.
- **Q4 (decided, owner): option (b).** The amber glow around Play is dropped on the Darwin screen only, with a rule scoped to `.darwin`. It stays on the home screen and in the kids' game.

