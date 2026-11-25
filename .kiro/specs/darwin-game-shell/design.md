# Design: Darwin Game Shell

Requirements: `requirements.md` (owner answers Q1 to Q3 are there; Q4 to Q6 are proposed here).

## 1. Facts the design depends on

| Fact | Where | Consequence |
|---|---|---|
| `.darwin` is `height: 100dvh; overflow-y: auto`, and everything stacks inside it. | `darwin.css` line 3 | The shell replaces this with a grid of fixed rows; only named panels get `overflow: auto`. |
| `computeLayout({ cells, width, maxHeight, minTile, maxTile })` already picks the largest tile that fits a width and a height, down to `minTile` (12 px up to 2,000 cells, 4 px above). | `arena/layout.ts` | Fit-to-box is a call with the stage's height; zoom is the same layout with a bigger tile. |
| The canvas is sized to the layout (`canvas.style.width = layout.width`), inside `.arena__frame` with `max-height: 80vh; overflow: auto`. | `ArenaCanvas.tsx` lines 34 to 83, `darwin.css` | The canvas becomes the size of its box; the layout is drawn into it with an offset (pan) and a scale (zoom). |
| `drawArena(ctx, layout, view, colors, options)` draws every cell of a layout; at 10,000 cells it takes about 1.6 ms a frame (smoke test). | `arena/draw.ts` | The magnifier and the overview map can call the same function on two small canvases without a new renderer. |
| Hover is React state, set on pointer move (allowed in that file: "React state here is only the hover cell and the canvas width"). | `ArenaCanvas.tsx` line 173 | The magnifier's position must use a ref and a redraw, not state, or it would re-render on every pointer move. |
| `BottomSheet` is a `<dialog>` with a title, a close button and focus handling. | `src/ui/BottomSheet.tsx` | Drawers reuse it, with a new `placement` of `bottom` (phones) or `side` (wide); one component, one focus behaviour. |
| Text tokens: `--fs-sm` 14 px, `--fs-md` 16 px; hints use `--fs-sm` in `--color-ink-soft`; code 13 to 14 px; no `max-width` in `ch` on Darwin text. | `index.css`, `darwin.css` | The readability pass is mostly CSS (section 7), plus shorter copy. |

## 2. Principles

1. **The screen is a frame; only lists scroll.** A scrolling panel always has a visible edge and its own scroll.
2. **Nothing is removed.** Every control of today has a new place (table in section 8).
3. **The arena is the game.** It gets every pixel the frame does not need.
4. **Measurable readability.** Every text rule is a number that a browser check can verify.
5. **A safe way out.** When the window is too small, fall back to the scrolling column instead of cutting things off.

## 3. The shell

```
Phone (< 1,000 px)                      Wide (>= 1,000 px)
+----------------------------------+    +----------------------------------------------------------+
| Home  Darwin 1961   Menu  ♪  ☾   |    | Home  Darwin 1961   [Arena][Build][Missions]  Menu ♪ ☾  |
+----------------------------------+    +-------------------------------------+--------------------+
| stage: one area                  |    | Arena                               | Build (workbench)  |
|  (Arena, or Build)               |    |  HUD + arena + control bar          |  header row        |
|                                  |    |                                     |  brain (scrolls)   |
|                                  |    |                                     |  status line       |
+----------------------------------+    |                                     |  tray              |
| [Arena]   [Build]   [Missions]   |    +-------------------------------------+--------------------+
+----------------------------------+
```

- `.darwin` becomes `display: grid; grid-template-rows: auto 1fr auto; height: 100dvh; overflow: hidden`. Row 1 the top bar, row 2 the stage (`min-height: 0`, so its children can scroll inside it), row 3 the tab bar on phones (empty on wide screens, where the area buttons sit in the top bar, Q5).
- **Phones held sideways (Q4):** `@media (orientation: landscape) and (max-height: 559px)` switches the grid to columns: a 64 px rail on the left (Home, Arena, Build, Missions, then Menu, sound and theme at the bottom; each 44 px or more) and the stage on the right with the full height. One area at a time, as on phones. Build puts the tray as a column on the right of the brain panel. Measured for 740 x 360: arena box about 700 x 210 px after the score row and the control bar, so 1,000 cells get tiles of about 6 to 7 px, with the magnifier.

```
Phone held sideways (e.g. 740 x 360)
+----+------------------------------------------------------+
| ⌂  | score bar · mission chip                             |
| ▣  |                                                      |
| ✎  |                 the arena (fits)                     |
| ⚑  |                                                      |
| ☰  | [ Play ]  speed   Log  Graph  More  Zoom             |
| ♪☾ |                                                      |
+----+------------------------------------------------------+
```

- **Fallback mode:** a `useShellFits()` hook watches `matchMedia('(min-height: 320px) and (min-width: 320px)')`. When it does not match (in practice: big browser zoom), `.darwin` gets `data-shell="scroll"`, the grid rows become `auto`, and `overflow-y: auto` comes back; everything else renders the same.
- The tour card (`.darwin-tour`) becomes a bubble positioned near its target in the stage (absolute, inside the stage's box), never covering the target; on phones it sits just above the tab bar.

## 4. The Arena area

```
+----------------------------------------------------------+
| ████████████░░░░░░░░██████  You 247 · Sleepy Sam 240  ⓘ  |  <- score bar
| [⚑ 1 Wake up ★★☆]                              [map]   |  <- mission chip, overview map when zoomed
|                                                          |
|                    the arena canvas                      |
|                (fits the box; zoom + pan)                |
|                                                          |
| [   Play   ]  Speed [100/s v]   Log  Graph  More  Zoom   |  <- control bar
+----------------------------------------------------------+
```

### 4.1 Fitting and zoom

- `ArenaCanvas` measures its box (width and height) with the existing `ResizeObserver`, extended to height.
- `fit = computeLayout({ cells, width: boxW, maxHeight: boxH, minTile: 2 })`. With `minTile` 2 it always fits (10,000 cells in a 900 x 600 box gives about 3 px).
- **Zoom level** `z` from 1 to 8 (slider in the Zoom drawer, + and − on the control bar, keys `+`, `-`, `0`). The drawn layout is `computeLayout({ cells, width: boxW * z })` (tile grows with z, rows stay multiples of 10); the canvas stays the box size, and `drawArena` draws through `ctx.translate(-panX, -panY)`. Pan is clamped to the layout.
- **Pan:** pointer drag (when z > 1), wheel and trackpad, two fingers on touch; the keyboard cursor scrolls the view so the cursor cell stays visible.
- Zoom and pan live in a ref plus one small piece of React state for the slider's value (changes only on slider input, not per frame).
- **Overview map:** when z > 1, a 160 x 100 px canvas in the top right corner draws the fit layout (redrawn every 4th frame) and a frame rectangle for the view; a tap moves the view there. Hidden at z = 1.

### 4.2 The magnifier

- A 160 px round canvas, drawn with `ctx.scale(5)` around the point, using the fit layout and `drawArena`, plus the cell's address and owner (from `cellInfo`) in a label under it.
- **Mouse:** follows the pointer while over the arena, when the magnifier toggle is on (on by default when the tile is under 8 px).
- **Touch:** press and hold 300 ms on the arena shows it above the finger; moving the finger moves it; lifting hides it and selects the cell (as a tap does today).
- **Keyboard:** the toggle button or `M` shows it at the cursor cell.
- The position is a ref; pointer moves call `redraw()` (the existing pattern), not `setState`. The inspector line keeps using its state (it only changes when the cell changes).

### 4.3 HUD and drawers

| Part | Content | Notes |
|---|---|---|
| Score bar | The existing bar of who holds the arena; next to it each side's swatch, short name and cells; an ⓘ button opens the **Score drawer** (alive, copies, removed per side, the status sentence, "Details as text"). | One line; names cut with an ellipsis, full names in the drawer. |
| Mission chip | `⚑ 1 Wake up ★★☆`, or `Free game`. Opens the **Mission drawer** (goal, stars, hint, All missions, Leave) or the setup summary with "Change setup". | Replaces today's banner. |
| Control bar | Main button (as today's states), speed, and icon buttons with labels: Log, Graph, More, Zoom. | The bar is the only place of Play. |
| Drawers | Log (the event log, R6.6), Graph (graph and its table), More (step, jumps, restart, new game, timeline, pause at), Zoom (slider, + and −, magnifier toggle, "whole arena"). | `BottomSheet` with `placement`: bottom on phones (max 85% of the stage), side on wide screens (420 px). One open at a time, kept in a small `drawer` state in `DarwinScreen`. |
| Result | The existing result (stars, what happened, Show me the block, Try a change, Next), as a drawer over the arena (Q6, decided). | The final arena stays visible. |

## 5. The Build area (workbench)

```
+---------------------------------------------+
| Creature [My creature v]  ↶ ↷  🛡 Hide 6 [−][+] |  <- header row (two rows on phones)
| [Play it]  [Test]  [Code]                     |
+---------------------------------------------+
| brain panel (scrolls)                         |
|   Look around, jumping 7 cells each time.     |
|   If it is an enemy:                          |
|      Attack what you saw.                     |
+---------------------------------------------+
| 44 of 100 cells · 1 tip  [Show]               |  <- status line
+---------------------------------------------+
| [👁 Look][? If][⚔ Attack][⧉ Copy][⌖ Poke]...  |  <- tray (one row, scrolls sideways on phones)
+---------------------------------------------+
```

- **Header row:** creature picker, name (in a small "Rename" field behind the picker on phones), undo, redo, Hide stepper; then Play it / Try it in the mission, Test, Code. Blocks / Code mode switch moves into the Code drawer ("Edit as code" there opens the Code editor in the brain panel's place).
- **Brain panel:** the existing block cards, in a scrolling box. The strip preview moves into the status line's drawer.
- **Status line:** size meter and the number of tips; "must fix" problems shown in full here; Show opens the **Advice drawer** with the full list and the fix buttons.
- **Tray:** every block as a tile (icon and name, 56 px tall). On phones one row that scrolls sideways with a fade at the edge as the cue; on wide screens two rows that fit. "Add inside the If" keeps working through the target line above the tray ("Next block goes inside If it is an enemy, change").
- **Drawers:** Test (the test card), Code (Code view, Edit as code, the mode switch), Advice, Study (famous creatures).

## 6. Missions, Menu and sheets

The Missions drawer, the Menu, Library, Setup, Guide and Batch keep their content and become drawers of the same component; their inner lists get the rules of section 7. The Guide's text gets `max-width: 65ch`.

## 7. Readability

### 7.1 Tokens and base rules

Added to `darwin.css` (scoped to `.darwin`, so the kids' game does not change):

```css
.darwin {
  --read-size: var(--fs-md);      /* 16 px: the smallest running text */
  --read-leading: 1.55;
  --read-measure: 65ch;
  --code-size: 15px;
  --code-leading: 1.6;
  line-height: var(--read-leading);
}
.darwin p, .darwin li, .darwin dd { max-width: var(--read-measure); }
```

- `.darwin__hint` becomes `--fs-md` in `--color-ink` when it is a sentence; a new `.darwin__meta` (14 px, ink-soft) is only for short labels (counters, addresses, blurbs). Each current use is sorted into one of the two (task 5.2).
- Code (`.codeview__lines`, `.editor__text`, `.editor__gutter`, `.darwin__source`) goes to 15 px and 1.6; the editor's `LINE_HEIGHT` constant (21) becomes 24 to match (`EditorPane.tsx`).

### 7.2 Lists

One pattern, `.read-list`, for the event log, advice, missions, the Library, results and the Guide's lists:

- each item is a row with `gap: var(--space-3)`, at least 8 px between items and a 1 px separator in the theme's border colour at 30%;
- an **anchor** first: an icon (24 px) or a number or a time in a fixed-width column; then one sentence;
- the main sentence in `--color-ink`, any second detail on its own line in `.darwin__meta`.

**Event log row:** `[icon] [  1,038 ] Sleepy Sam's ▣ creature was removed by ▣ My creature at cell 340.` The icon by kind (eye for a look, cross for a removal, two squares for a copy, arrow for the turn, flag for the end, warning for the umpire); the number right-aligned in `tabular-nums`; each side's name preceded by its swatch. The event's `t` stays in a `data-t` attribute, so the jump and the smoke test read the number from data, not from text (R6.8).

### 7.3 Wording

Rewritten to at most about 20 words, details behind "More":

| Today | New |
|---|---|
| `HIDE_HELP` (3 sentences) and "This game allows 20; 6 will be hidden." | "Hidden cells can't be hurt." + meta "6 of 20 allowed" + More: the turn rule. |
| Brain hint "Runs from top to bottom, then starts over. Every copy runs the same brain." | "Runs top to bottom, then starts over." |
| Shelf `help` texts (1 to 2 long sentences each) | One short sentence each; the current text stays behind More in the block's "What does this do?". |
| Mission goals and hints | Checked against 20 words; the hint is one sentence. |
| Result sentence ("You won at instruction 1,038, holding 247 cells with 0 copies made.") | Two short lines: "You won at instruction 1,038." / "247 cells, no copies." |
| Tour steps | One sentence each. |

The plain-language umpire sentences (`violationText`) stay, as they come from the engine; the UI puts them on their own line after a short lead ("Removed by the umpire:").

### 7.4 The check

`scripts/darwin-a11y.mjs` gets a readability section. For every visible element with its own text in `.darwin`, it reports:
- font size under 16 px when the text has more than five words;
- line height under 1.5 for text of more than one line;
- rendered line length over 75 characters (width divided by the average character width);
- grey text (`--color-ink-soft`) carrying more than five words;
- list items with less than 8 px between them.

It runs in both themes at 360 and 1,400 px, on the Arena, Build, each drawer, the Missions drawer and the Guide.

## 8. What moves where

| Today | After |
|---|---|
| Area buttons under the header | Tab bar at the bottom (phones); in the top bar (wide, Q5) |
| Mission banner | Mission chip + Mission drawer |
| Play bar | Control bar at the bottom of the arena |
| Score strip with per-side text | Score bar on top + Score drawer |
| Status line under the arena | Score drawer |
| "More controls" with graph and log | More, Graph and Log drawers |
| "Details as text" | Score drawer |
| Workshop sections in one column | Header row, brain panel, status line, tray, drawers |
| Arena `max-height: 80vh` with scroll | Fits its box; zoom, pan, overview map, magnifier |

## 9. Delivery

| Slice | Content | Requirements |
|---|---|---|
| A | The shell (grid, bottom tabs, top bar, fallback mode), drawers component, the Arena HUD and drawers, the result drawer. The arena fits its box (no zoom yet). | R1, R2, R4, R7 |
| B | Zoom, pan, overview map, magnifier. | R3 |
| C | The Build workbench. | R5 |
| D | The readability pass and its check. | R6 |

Recommended order: A, then D (the owner's reading complaint is felt everywhere and D is mostly CSS and copy), then B, then C. Each slice passes all gates and stops for the owner.

## 10. Risks

| Risk | What reduces it |
|---|---|
| The arena gets too small on phones with HUD, control bar and tabs (360 x 780 leaves about 500 px). | Fit with small tiles, the magnifier and zoom; HUD rows of 44 px; the tab bar 56 px. Measured in the layout check. |
| Content hidden on short windows. | The rail layout for phones held sideways; fallback mode under 320 px; checked at 740 x 360, 930 x 430, 300 x 568, 568 x 300 and 400% zoom. |
| Drag to pan fights with the page or with tapping a cell. | Pan only when zoomed; a tap without movement selects; `touch-action: none` on the arena only when zoomed. |
| Redrawing three canvases costs frame time. | Overview map every 4th frame; magnifier only while shown; the smoke test's draw-time numbers as the budget (today mean 2 ms at 2,000 cells). |
| More drawers mean more taps for frequent things. | Play, speed and the score stay on screen; the log is one tap. |
