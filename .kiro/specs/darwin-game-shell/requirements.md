# Requirements: Darwin Game Shell (a fixed game screen, and text that is easy to read)

> Status: **built** (slices A, D, B and C, tasks 1 to 7; decisions D147 to D156 in `theme-foundation/requirements.md`). The requirements below are what was asked; where the build differs the decision log says why (the tray tiles are one word; the Go to cell field is in More controls). Owner answers: tabs at the bottom on phones; a zoom slider and a magnifier for big arenas; long lists scroll inside their own panel and must be easy to read; a rail layout for phones held sideways; area buttons in the top bar on wide screens; the result as a drawer.
> Builds on: `darwin-playable` (the game-first screen, blocks, missions), `ui-polish-spacing` (spacing scale), `theme-foundation` (two themes, decision log).
> Sources: `src/ui/darwin/darwin.css`, `src/ui/darwin/DarwinScreen.tsx`, `src/ui/darwin/arena/layout.ts`, `src/ui/darwin/arena/ArenaCanvas.tsx`.

## Introduction

### The problem

The Darwin screen is one tall page. `.darwin` is a box of `100dvh` with `overflow-y: auto`, and inside it the header, the area buttons, the tour, the mission, Play, the arena, the score, "More controls", the graph and the event log stack in one column, with the workshop beside or under them. The owner first allowed this screen to scroll and now does not like it: scrolling a page feels like a website, not a game. The kids' game, by contrast, is full screen and never scrolls.

The owner also finds the text tiring to read, especially in lists. What the stylesheet shows:

| Cause | Where |
|---|---|
| Much of the text is small and grey: hints, blurbs and notes are 14 px (`--fs-sm`) in `--color-ink-soft`. | `.darwin__hint`, `.shelf__tile span`, `.darwin__legend` (0.9em), the event log (0.95em). |
| Lines have no length limit, so on a wide screen a paragraph runs the full panel width. | Mission goals, hints, Guide text, result sentences. |
| Lists are dense: items are lines of text with little space between them and no visual anchor (icon, number, bold start). | The event log, the advice list, the Library, the missions list, the brain outline, the Code view. |
| Many sentences are long and stack several ideas ("Hidden cells cannot be hurt: a look at one of them hands the turn to its owner instead. The game sets how many you may hide. This game allows 20; 6 will be hidden."). | `HIDE_HELP`, shelf help, hints, the umpire sentences. |
| Code is 13 to 14 px monospace. | Code view, editor, source in sheets. |

### The idea

1. **A fixed game screen.** The screen always fills the window; the page never scrolls. Everything has a fixed place: a slim top bar, the arena filling the middle, a HUD over it, a tab bar at the bottom on phones. Only long lists scroll, inside their own panel.
2. **The arena fits its box** at any size, with a zoom slider, an overview map when zoomed, and a magnifier.
3. **Extras live in drawers**, opened from the HUD, not stacked under the arena.
4. **Build is a workbench**: the brain in its own panel, the block shelf as a fixed tray.
5. **A readability pass** with measurable rules: size, line height, line length, contrast, spacing, and shorter wording.

### What stays as it is

- The engine, the blocks, the missions, the stores and saved data. **No change in `src/core/` or `src/store/` is planned**, except possibly a store flag for which drawer is open (see design).
- Every control and piece of information of today stays reachable. Things move; nothing is removed.
- Both themes, 44 px targets, WCAG AA, the spacing scale.

### Out of scope

- The kids' game, the home screen and the settings modal.
- New game features (new blocks, missions, rules).
- A full redesign of the Guide's content. Its text gets the readability rules (R6); its sections stay.

### Project rules that apply

`src/core/` stays framework-agnostic. No `any`. No `setState` inside `useFrame` or render loops; the arena canvas keeps drawing outside React state. Spacing comes from the `--space-*` scale.

## Glossary

- **Shell:** the fixed frame of the screen: top bar, stage, and (on phones) the tab bar.
- **Stage:** the space between the top bar and the tab bar, where an area is shown.
- **HUD:** controls and numbers drawn over the edges of the arena: score bar, mission chip, control bar.
- **Drawer:** a panel that slides in over the stage (from the bottom on phones, from the side on wide screens) and closes again.
- **Tray:** the block shelf as a fixed strip at the bottom of the workbench.
- **Fallback mode:** the old scrolling page, used only when the window is too small for the shell.
- **Readable text rules:** the numbers in R6.

## Requirements

### Requirement 1: The screen does not scroll

**User story:** As a player, I want the Darwin screen to stay put like a game, so that it does not feel like a web page.

#### Acceptance criteria

1. THE Darwin screen SHALL fill the window exactly (`100dvh` by `100vw`, safe areas respected) and the screen itself SHALL NOT scroll in either direction at any window size where the shell fits (R1.4).
2. ONLY these SHALL scroll, each inside its own panel with a visible edge: the brain, the event log, the Guide, the missions list, the Library, the Setup, the Code view and the Code editor. Nothing else on the screen scrolls.
3. A scrolling panel SHALL keep its own scroll position when it closes and opens again during the session, and SHALL NOT pass scrolling on to the screen when it reaches its end (`overscroll-behavior: contain`).
4. WHEN the window is too small for the shell (under 320 CSS px tall, or under 320 px wide, which in practice means large browser zoom), THE screen SHALL switch to fallback mode: the same content in one scrolling column, so nothing is ever cut off (WCAG 1.4.10 Reflow). The switch SHALL happen on resize without a reload. Phones held sideways are not in fallback mode; they get the rail layout (R2.6).
5. THE shell SHALL be the same in both themes and at every width from 320 to 1,400 px and above (the layout checks cover 320, 360, 768, 1,000 and 1,400 px, portrait and landscape).

### Requirement 2: Tabs at the bottom on phones

**User story:** As a phone player, I want the areas at the bottom of the screen, under my thumb, like other games.

#### Acceptance criteria

1. BELOW 1,000 px wide, Arena, Build and Missions SHALL be a tab bar fixed at the bottom of the screen, above the safe area, each tab with an icon and a word, at least 56 px tall.
2. THE selected tab SHALL be shown by more than colour (a filled icon, a bar, or bold text), and exposed to assistive technology as the current page.
3. THE top bar SHALL be one row, at most 56 px plus the safe area: Home, the title (shortened on phones if needed), Menu, sound and theme.
4. FROM 1,000 px wide, the Arena and Build SHALL be side by side in the stage (as today, D142) and Missions SHALL open as a drawer; the tab bar MAY move into the top bar there.
5. Missions SHALL open as a drawer at every width (D144 stays).
6. ON a window wider than it is tall and less than 560 px tall (a phone held sideways), THE screen SHALL show one area at a time, with the area tabs and the top bar's buttons (Home, Menu, sound, theme) in a rail down the left edge, each at least 44 px, so the stage gets the full height. In Build the brain panel and the tray SHALL sit side by side (tray as a column) instead of stacked.

### Requirement 3: The arena fits, with a zoom and a magnifier

**User story:** As a player, I want to see the whole arena at once, and to look closer when cells are small.

#### Acceptance criteria

1. THE arena SHALL fill the space the stage leaves it, and its tile size SHALL be chosen so the whole arena fits that box without scrolling (`computeLayout` with the box's width and height).
2. WHEN the fitted tile is smaller than a readable size (proposed: 8 px, which happens for 10,000 cells, and for 2,000 cells on phones), THE arena SHALL still fit, and the zoom becomes useful:
   - a **zoom slider** from "whole arena" to at least 8 times, with + and − buttons, and keyboard (`+`, `-`, `0` for whole arena);
   - when zoomed, the arena **pans** by dragging, with the arrow keys of the existing cell cursor, and with the wheel or two fingers;
   - when zoomed, an **overview map** in a corner shows the whole arena small, with a frame for the part on screen; tapping the map moves the view there.
3. A **magnifier** SHALL show the cells around a point at a larger size (proposed: about 5 times, a circle or square of about 160 px): while the pointer is over the arena on a mouse, while a finger is held on the arena on touch, and following the keyboard cursor when turned on (a toggle button, and the `M` key). It SHALL show the cell's address and owner like the inspector does today.
4. Zoom and magnifier SHALL NOT change the game, and SHALL keep the canvas drawing outside React state (the project rule): pointer moves update refs, not state.
5. THE arena's text alternative ("Details as text") and the keyboard cursor SHALL keep working.

### Requirement 4: A HUD over the arena, extras in drawers

**User story:** As a player, I want the arena to be the screen, with the controls around it, and the details out of the way until I want them.

#### Acceptance criteria

1. ON the Arena area, THE score bar (who holds how much, today's `.strip__bar`) SHALL sit along the top edge of the arena, with each side's name and cells next to it in one short line.
2. A **mission chip** SHALL show the mission's number, short title and stars in one line; tapping it opens the mission's goal, star lines, hint and "Leave the mission" in a drawer. Outside a mission the chip says "Free game" and opens the setup summary.
3. A **control bar** along the bottom edge of the arena SHALL hold the main button (Play, Pause, Keep playing, Play again, Play the new version) and the speed, and icon buttons for the drawers: **Log**, **Graph**, **More controls** (step, jumps, restart, new game, timeline, pause at), **Zoom**.
4. THE game status sentence and the per-side numbers (alive, copies, removed) SHALL be one tap away in the score drawer or a "details" button, not always on screen. The live announcement for screen readers SHALL stay as it is.
5. Drawers SHALL slide up from the bottom on phones (at most 85% of the stage height, the arena still visible above) and in from the side on wide screens; only one drawer is open at a time; each has a title, a close button, Escape closes it, and focus moves into it and back out to the button that opened it.
6. THE result at the end of a game (stars, what happened, Try a change, Show me the block, Next mission) SHALL open as it does today; it MAY become a drawer instead of a full sheet.
7. THE tour SHALL point at controls in their new places, as a bubble that does not cover the control it points at.

### Requirement 5: Build as a workbench

**User story:** As a player building a creature, I want the brain and the blocks in fixed places, so I build without scrolling up and down.

#### Acceptance criteria

1. THE Build area SHALL have three fixed parts: a **header row** (creature picker, name, undo, redo, Hide), the **brain panel** (scrolls by itself), and the **tray** of blocks along the bottom (or the side on wide screens), always visible.
2. THE tray SHALL show every block as a tile with an icon and its name (the blurb under it MAY be dropped on phones and shown on long press or focus). On phones it MAY scroll sideways as one row of tiles, the only sideways scroll allowed, with a visible cue that it continues.
3. Adding a block SHALL bring the new block into view in the brain panel and announce it (as today).
4. THE size meter and the advice SHALL be a compact status line above the tray ("44 of 100 cells. 1 tip."), opening the full advice in a drawer; a "must fix" problem SHALL stay visible in that line until fixed.
5. Test, Show the code and Edit as code SHALL open in drawers. "Play it" or "Try it in the mission" SHALL stay one tap away in the header row or the status line.

### Requirement 6: Text that is easy to read

**User story:** As a player, I want to read lists and explanations without effort.

#### Acceptance criteria

1. **Size.** Running text and every list item (event log, advice, missions, Library, brain sentences, Guide, results) SHALL be at least 16 px (`--fs-md`). 14 px (`--fs-sm`) SHALL only be used for short labels of up to about five words (a tile's blurb, a counter, an address), never for a sentence.
2. **Line height.** Running text and list items SHALL have a line height of at least 1.5; headings at least 1.2.
3. **Line length.** Paragraphs and list items SHALL be at most about 65 characters wide (`max-width: 65ch`), on every screen width.
4. **Contrast.** Text SHALL meet WCAG AA (4.5:1). Grey (`--color-ink-soft`) SHALL only be used for secondary details that sit next to the main text, never for the main text of a list item or for a whole sentence of instructions.
5. **Lists.** Every item of a list SHALL be visually separate: at least `--space-2` (8 px) between items, or a separator line; each item SHALL start with an anchor that can be scanned (an icon, a number, a time, or a bold first word), followed by one idea. Long items SHALL not wrap into a block of grey text.
6. **The event log** SHALL show one event per row: a small icon for the kind of event (look, remove, copy, turn passes, removed by the umpire, end), the instruction number in a fixed-width column, and a short sentence where the names of the two sides are marked with their side's colour swatch. Rows SHALL be at least 44 px tall, as they are buttons.
7. **Wording.** Every hint, help text and tip on the main screens SHALL be at most about 20 words in one or two short sentences, with any further detail behind a "More" toggle. The current long texts SHALL be rewritten to this rule (a list is in the design).
8. **Numbers** SHALL be grouped (1,038 not 1038) wherever a person reads them, except where a number is read back by code (the log's instruction column keeps a plain number in the data, and shows it grouped).
9. **Code** (Code view, Code editor, sources in sheets) SHALL be at least 15 px with a line height of at least 1.6.
10. A check SHALL measure rules 1 to 4 and 6 in the browser for both themes at 360 and 1,400 px and report every element that breaks them (an extension of `scripts/darwin-a11y.mjs`).

### Requirement 7: Accessibility and devices

**User story:** As any player, I want the fixed screen to work with keyboard, touch, mouse, screen readers and zoom.

#### Acceptance criteria

1. EVERY control SHALL be at least 44 px (56 px for the tab bar), with a visible focus ring, in a Tab order that follows the screen: top bar, stage, control bar, tab bar.
2. THE fallback mode (R1.4) SHALL be checked at 300 x 568, at 568 x 300, and at 400% zoom on a 1,280 px window; the rail layout (R2.6) at 740 x 360 and 930 x 430.
3. `prefers-reduced-motion` SHALL turn off drawer slides, the zoom animation and the tour's pulse.
4. THE kids' game SHALL load none of it; the Darwin download stays within a budget set in design (today 60.0 KB of script and 4.8 KB of styles gzipped, budget 64 and 6, which may be raised once, with the reason recorded).

### Requirement 8: Gates and no regressions

1. `npm run build`, `npm run lint` (0 problems) and `npm test` SHALL pass after every task; counts are reported.
2. THE browser checks (`darwin-smoke`, `darwin-workshop`, `darwin-game`, `darwin-a11y`, `darwin-layout`, `darwin-sheets`) SHALL be updated for the new places of things and pass; `darwin-layout` SHALL also report that the screen does not scroll.
3. Saved data from before SHALL load unchanged.
4. Decisions made during the work go into the decision log at the top of `theme-foundation/requirements.md` (next free D-number).

## Decisions and open questions

- **Q1 (decided, owner).** Tabs at the bottom on phones.
- **Q2 (decided, owner).** Both a zoom slider (with an overview map) and a magnifier.
- **Q3 (decided, owner).** Long lists scroll inside their own panel, and must be easy to read (R6).
- **Q4 (decided, owner and agent).** Landscape phones get their own layout instead of the scrolling fallback: the owner asked whether they could follow the desktop view; side by side does not fit in about 320 to 430 px of height (the arena would be about 380 x 210 px and the brain about 170 px tall), so they follow the desktop style with **one area at a time and a rail down the left** for the tabs and the top bar's buttons. The fallback is only for windows under 320 px tall or 320 px wide, and large browser zoom. See R2.6 and design 3.
- **Q5 (decided, owner).** On wide screens the area buttons move into the top bar.
- **Q6 (decided, owner).** The result at the end of a game opens as a drawer over the arena.
