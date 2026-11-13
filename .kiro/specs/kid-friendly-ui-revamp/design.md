# Design: Kid-Friendly UI/UX Revamp (touch first)

## 1. Overview

The revamp is almost entirely in `src/ui/` and `src/index.css`. It adds a few pure TypeScript modules (testable with Vitest in the existing node environment; there is no DOM test library in the project) and one small UI-only Zustand store. `src/core/` is not touched. The game store (`useGameStore`) keeps its current actions; two small additions are described in section 9.

Design principles, derived from the requirements:

1. **Direct manipulation.** The thing you touch is the thing that changes. No mode swaps.
2. **Stable screen.** Nothing that is on screen moves when selection changes; popovers float above.
3. **One tap per decision.** Direction, facing, level: all visible choices, one tap each.
4. **Forgiving.** No confirmation dialogs; Undo instead. Taps never become drags by accident; drags work without a "select first" step.
5. **Pure logic, thin components.** Drop target maths, popover placement, belt reorder/insert, undo coalescing and next-level are plain functions with tests.

### Current vs target (summary)

| Area | Today | Target |
| --- | --- | --- |
| Direction | select slot, toybox replaced, tap direction (+ confirm if playing) | select slot, D-pad floats next to it, 1 tap |
| Start facing | one button cycling 4 states, restarts each tap | 4-way D-pad, 1 tap |
| Edit while playing | "This restarts the match!" + 2 buttons | applies at once, Undo toast |
| Toybox | hidden while a slot is selected | always visible |
| Reorder | Move left / right buttons (swap neighbour only) | drag anywhere + buttons |
| Levels | `<select>` | button that opens a Levels sheet |
| Layout | rows 10% / 55% / 35% | auto header, flexible arena, dock panel (side in landscape, bottom in portrait) |
| Touch | hover preview, click only | Pointer Events, long-press info, `touch-action`, safe areas |

## 2. Architecture

```
src/
  core/                      (unchanged)
  store/
    useGameStore.ts          (small additions, see 9)
    beltModel.ts             (+ insertAt, moveToIndex, nextLevelId)
    editorStore.ts           NEW  UI-only state: selection, caption, undo toast, notice
    undoModel.ts             NEW  pure: snapshot, coalesce, inverse
  ui/
    layout/
      AppLayout.tsx          reworked: grid areas, orientation aware
    header/
      Header.tsx             reworked
      LevelButton.tsx        NEW
      LevelsSheet.tsx        NEW  native <dialog>
      RoundProgress.tsx      NEW
      TerritoryBar.tsx       NEW  (extracted from Header)
      LockChip.tsx           NEW  (extracted from Header)
    dock/
      Dock.tsx               replaces StickerDock.tsx (wiring only)
      Belt.tsx               reworked
      Slot.tsx               NEW  one slot (button + pointer handling)
      Toybox.tsx             reworked (cards)
      StickerCard.tsx        NEW  one toybox card
      SlotPopover.tsx        NEW  D-pad + move + remove, floating
      DirectionPad.tsx       NEW  shared by popover and sandbox facing
      SandboxPanel.tsx       NEW  species tabs, patience, facing
      Nudge.tsx              NEW  hammer hint, belt full / min messages, description bubble
      DragLayer.tsx          NEW  ghost + trash zone
    controls/
      Controls.tsx           reworked
    feedback/
      UndoToast.tsx          NEW
      WinnerBanner.tsx       reworked (actions)
    drag/
      dragModel.ts           NEW  pure: threshold, hit test, drop result
      useDrag.ts             NEW  pointer glue (refs and listeners)
    popoverPlacement.ts      NEW  pure
    stickerStyle.ts          NEW  category per sticker type (exhaustive Record)
    tokens.ts                updated
  index.css                  split by section, token driven
```

`StickerDock.tsx`, `FacingSwitch.tsx`, `SpeciesSwitch.tsx`, `PatienceStepper.tsx`, `SlotActions.tsx`, `RestartWarning.tsx` are removed once replaced (their logic moves into the new files). Folder moves are done in the same tasks as the rewrite so imports never break midway. `src/ui/` may stay flat if the folder split proves noisy; the file names above are what matters.

### Data flow

```
pointer/keyboard -> component -> editorStore (selection, caption, undo)
                              -> useGameStore actions (setSpeciesBelt, setFacing, setPatience, ...)
useGameStore (matchId, belts, playback) --selectors--> components
```

All game changes still go through the existing store actions; `editorStore` never holds game truth. Primitive selectors only (as today) so components do not re-render on every tick.

## 3. Layout

### 3.1 Grid

`AppLayout` is a CSS grid on `100dvh` with safe-area padding.

Landscape (`min-aspect-ratio: 1/1` and width >= 900px, iPad landscape, desktop):

```
+--------------------------------------------------+
| Header: [Level] [Round] [Territory] [Spotted]    |
+---------------------------------+----------------+
|                                 | Dock panel     |
|          Arena (3D)             |  Nudge         |
|                                 |  Belt          |
|                                 |  Toybox        |
|                                 |  Sandbox*      |
|                                 |  Controls      |
+---------------------------------+----------------+
```

- `grid-template-columns: minmax(0, 1fr) clamp(360px, 36vw, 460px)`.
- Dock panel scrolls vertically inside itself only if content does not fit (`overflow-y: auto; overscroll-behavior: contain`); the page itself never scrolls.

Portrait (iPad portrait, phones):

```
+------------------------+
| Header (1 or 2 rows)   |
+------------------------+
| Arena (3D)  min 40dvh  |
+------------------------+
| Dock: Nudge            |
|       Belt             |
|       Toybox           |
|       Sandbox*         |
|       Controls         |
+------------------------+
```

- `grid-template-rows: auto minmax(40dvh, 1fr) auto`, dock height by content, capped at 55dvh with inner scroll as a safety net.
- Controls sit at the very bottom (thumb zone); the Play button is the widest.

Both cases use `padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)`.

The existing `CameraRig` already re-fits the board when the canvas size changes, so no scene change is needed for the new arena shapes. The board stays fully visible (Req 6.5); this is checked manually at several sizes.

### 3.2 Belt sizing

Slots are sized from the dock's own width using a container query unit, so side panel and bottom dock both work:

```css
.dock { container-type: inline-size; }
.belt { --slot: clamp(56px, calc((100cqw - 5 * var(--gap) - 2 * var(--pad)) / 6), 76px); }
```

When the container is too narrow for six 56px slots (phones in portrait, below about 400px) the belt wraps to a 3×2 grid. Drop target maths uses nearest slot centre (section 5.2), which is correct for one row or two.

### 3.3 Toybox grid

`display: grid; grid-template-columns: repeat(auto-fit, minmax(84px, 1fr))`. Eight cards fit one row on iPad portrait, 4×2 in the side panel.

## 4. State

### 4.1 `editorStore` (UI only)

```ts
interface Selection { index: number; matchId: number; species: SpeciesId }
interface EditorState {
  selection: Selection | null;
  /** Bumped on every tap-select so the wobble animation restarts. */
  wobbleToken: number;
  captionType: StickerType | null;       // last touched sticker, for the description bubble
  notice: string | null;                  // short "why not" message (belt full, no room, ...)
  undo: UndoEntry | null;                 // the toast, see 4.2
  select(sel: Selection, opts?: { wobble: boolean }): void;
  clearSelection(): void;
  setCaption(type: StickerType | null): void;
  showNotice(text: string): void;
  ...
}
```

A selection is valid only for the `matchId` it was made in, except right after an edit, where the Dock re-selects in the new match (same as today's `keepSelected`). Reset, level change and sandbox tile placement drop the selection because `matchId` changes without a re-select.

Timers (toast expiry, notice expiry) live in one hook (`useTimedState`) with effect cleanup. Nothing runs in render.

### 4.2 Undo (`undoModel.ts`, pure)

```ts
type UndoEntry =
  | { kind: 'BELT';     species: SpeciesId; previous: readonly BeltEntry[]; expiresAt: number }
  | { kind: 'FACING';   species: SpeciesId; previous: StartFacing;          expiresAt: number }
  | { kind: 'PATIENCE'; species: SpeciesId; previous: number;               expiresAt: number };

captureBelt(species, current, now): UndoEntry
coalesce(existing: UndoEntry | null, next: UndoEntry): UndoEntry
isExpired(entry, now): boolean
```

- Snapshot = the value before the edit. Undo calls the matching existing action: `setSpeciesBelt`, `setFacing`, `setPatience`.
- **Coalescing:** if the toast is still active and has the same `kind` and `species`, keep the *original* `previous` and only extend `expiresAt`. Tapping through four directions then Undo returns to the state before the first tap, which is what a child expects.
- A different kind or species replaces the entry.
- Undo itself is not undoable (no redo). A successful Undo clears the toast and keeps the restored selection when the slot still exists.

### 4.3 Playback during edits

The store's `applyFreshMatch` already stops the clock and sets `playback` to `'idle'`, so an edit during a match leaves a fresh, paused-looking match (Req 4.4) without extra code. The Dock no longer calls `pause()`/`play()`. `needsRestartWarning` in `beltModel.ts` is deleted with its test, or kept if something else needs it (decided during task 9).

## 5. Interaction design

### 5.1 Selection and wobble

- **Tap on a filled slot** (not dragged): `select(..., { wobble: true })`. CSS class `slot--wobble` plays a 500 ms keyframe animation once; keyed by `wobbleToken` so a re-select restarts it. After it ends, the slot stays in `slot--selected` (lifted: `translateY(-3px) rotate(-2deg)`, larger shadow, ✓, grip mark).
- **Tap the selected slot again**, tap on empty dock area, or Escape: clear selection. The popover closes with it.
- **Toybox tap:** append (`appendSticker`), then select the new slot with wobble (this is how a new Peek gets its D-pad open at once, Req 1.3).
- **Direction change / move / remove** after selection are edits; they keep the selection (remove clears it) but do not re-wobble. The arrow badge on the slot does a quick pop animation instead.
- Wobble CSS lives on the slot's outer element; the "next" outline and "searching" pulse are on pseudo-elements/inner decoration so they do not fight the transform. While `slot--wobble` plays, the searching pulse is paused (Req 2.12).

CSS animation is used instead of `animejs` because these are DOM buttons, not R3F meshes; the tech rule about meshes does not apply, and CSS keeps the animation off the React render path.

### 5.2 Drag (pure model + thin hook)

`dragModel.ts` (no DOM, no React):

```ts
interface Point { x: number; y: number }
interface Rect  { left: number; top: number; width: number; height: number }

const DRAG_THRESHOLD_PX = 8;

exceedsThreshold(start: Point, now: Point): boolean

type DragSource =
  | { kind: 'SLOT'; index: number }
  | { kind: 'STICKER'; type: StickerType };

type DropResult =
  | { kind: 'MOVE'; from: number; to: number }     // reorder
  | { kind: 'INSERT'; at: number; type: StickerType }
  | { kind: 'TRASH'; index: number }
  | { kind: 'NONE' };

interface DropGeometry {
  slotRects: readonly Rect[];          // the 6 slots in order
  filled: number;                      // belt length
  trash: Rect | null;                  // only while dragging a SLOT
}

resolveDrop(source: DragSource, point: Point, geo: DropGeometry, rules: { canAdd: boolean; canRemove: boolean }): DropResult
nearestSlot(point: Point, rects: readonly Rect[]): number     // by distance to centre; works for 1 or 2 rows
```

Rules in `resolveDrop`:
- Inside `trash` and source is a SLOT: `TRASH` if `canRemove`, else `NONE`.
- Otherwise the target index is `nearestSlot`, clamped to `0..filled` for INSERT (index `filled` means "append") and `0..filled-1` for MOVE.
- A MOVE with `from === to` is `NONE`.
- INSERT while `!canAdd` is `NONE` (the caller shows the "belt is full" notice).
- Pointer farther than about 1.5 slot sizes from every valid slot: `NONE` (return animation).

`useDrag.ts` (the only DOM-aware part):
- `onPointerDown` on a slot/card records the start point, calls `setPointerCapture`, and waits.
- `onPointerMove` after `exceedsThreshold` creates the drag: measures `getBoundingClientRect()` of the six slots and the trash zone **once**, shows the ghost, then moves it by writing `style.transform` on a ref every move. No React state changes per pointer move; only the drop highlight index changes, and only when the index changes (a primitive in a tiny store/ref-bound state).
- `onPointerUp`: if never past the threshold, it is a tap (the component's tap handler runs). Otherwise `resolveDrop`, apply through the store, and suppress the synthetic `click` that follows.
- `onPointerCancel` / `Escape` / lost capture: cancel, ghost returns to origin.
- `touch-action: none` on slots and cards so the browser does not take the gesture; `contextmenu` is prevented on them; `-webkit-touch-callout: none; user-select: none`.
- Keyboard `click` (Enter/Space) still works because it does not go through pointer events.

**Live preview (added after review).** A highlighted target slot read as "swap" while the real result is an insert that pushes the others, so the belt now previews the result while dragging:
- `previewLayout(source, result, filled)` (pure) returns, for each sticker, the position it is shown at, the gap position, and which sticker is lifted. It uses `moveToIndex` / `insertAt`, so it cannot disagree with the edit (the tests compare it with those functions for every move and insert).
- `resolveDropSticky(...)` keeps the previous target near the edge between two slots until the pointer is clearly closer to the new one (`HYSTERESIS_RATIO`). Both the preview and the final drop use it, with the last shown result as the reference, so a drop is always what was shown.
- The six slot rects are measured once at drag start. Slots are moved with CSS `transform: translate(...)` only (never layout), so the hit-test geometry never changes during a drag and there is no feedback loop. The result lives in the drag store; it changes only when the target changes.
- The dashed gap marker is a fixed overlay at the gap's rect, drawn by the drag layer. Run-order numbers show the previewed order. With reduced motion the slots jump instead of sliding.
Ghost: a fixed-position clone of the slot/card visual (same classes), `pointer-events: none`, with a slight scale-up. The source slot dims (`slot--ghosted`). Return animation on cancel: a 150 ms CSS transition to the origin rect.

Trash zone: appears in the Belt row's right side only while a SLOT drag is active (hidden otherwise so it never adds clutter). When `canRemove` is false (2 stickers) it shows disabled with the tooltip "Need at least 2".

### 5.3 SlotPopover and DirectionPad

```
        [ ↑ ]
   [ ← ] [ icon ] [ → ]       D-pad: 3×3 grid, centre shows the sticker
        [ ↓ ]
   [ ◀ Move ] [ Move ▶ ] [ 🗑 ]
```

- Non-directional sticker: only the bottom action row is shown.
- Non-modal: no backdrop, taps elsewhere pass through (and also clear the selection if they land on empty dock/arena).
- D-pad buttons: 56 px, `aria-pressed` on the active one, roving tabindex with arrow keys moving focus and Enter/Space applying. Active direction uses the sticker's category color plus a thick outline and a check dot (not color alone).
- Placement is computed by `popoverPlacement.ts` (pure):

```ts
placePopover(input: {
  anchor: Rect;                       // selected slot
  size: { width: number; height: number };
  viewport: { width: number; height: number };
  insets: { top: number; right: number; bottom: number; left: number };   // safe areas
  keepClear: readonly Rect[];         // toybox, controls, the other slots
  gap: number;
}): { x: number; y: number; side: 'above' | 'below' | 'left' | 'right'; arrowOffset: number }
```

  It tries `above, left, below, right`, takes the first side where the popover is fully inside the viewport (minus insets) and does not intersect `keepClear`, clamps along the other axis, and falls back to the side with the most free space. In portrait that is normally *above* (over the arena); in the side-panel landscape layout it is *left* (over the arena). The Toybox is therefore never covered (Req 3.1).
- The popover is positioned with `position: fixed` and `transform`, measured in a layout effect when selection or viewport changes; it is not recomputed per frame.
- Re-measure on resize/orientation change (`ResizeObserver` on the dock).

### 5.4 Sandbox panel

Shown only in Custom Sandbox, below the Toybox, titled "Sandbox".

- **Whose stickers:** two large tabs "Blue Blobs · N tiles" / "Orange Spikes · N tiles", species color fill when active, check mark on active.
- **Start facing:** `DirectionPad` (compact) bound to `setFacing`. Current facing highlighted. Same Undo path.
- **Patience:** `− 🔎 N +` with the sentence under it, "Gives up after N misses". `+/-` at touch size.
- **Tile tap hint:** "Tap a tile on the board to choose where they start" (moved from the caption area).

### 5.5 Nudge / description bubble

One reserved area above the Belt (fixed `min-height`, so no layout jump) showing, in priority order: notice (belt full, no room, ...) > no-hammer nudge > description of the last touched sticker. Text 16 px+. Long-press (400 ms, no movement) on a Toybox card or slot shows its description without adding it; the following pointerup is swallowed. Hover is not used. Set via `setCaption`.

### 5.6 Header and Levels sheet

- `LevelButton`: "Level 2 · Bunny Swarm ▾" (sandbox: "Custom Sandbox"). Min 56 px tall.
- `LevelsSheet`: native `<dialog>` opened with `showModal()` (free focus trap, Escape, top layer). Styled as a bottom sheet in portrait and a centered card in landscape. Backdrop click closes (click where `event.target === dialog`). One card per preset: level number, name, `description`, and the enemy belt as emoji row so kids can *see* what they face; a check on the current one. Custom Sandbox is the last card with a distinct dashed look. Choosing a card calls `selectOpponent` and closes.
- `RoundProgress`: "Round N / M" plus a thin bar.
- `TerritoryBar`: existing logic, numbers at 16 px+.
- `LockChip`: icon + short words ("Blue Blobs spotted!" / "Nobody spotted yet"), species colored border plus icon, pulse retained under reduced-motion rules.

Phone portrait puts the level button on the first row and the round/territory/spotted items on a second row (`flex-wrap`).

### 5.7 Controls

- Play/Pause: the largest button (min 88 px tall, wide), green, always the first and the closest to the bottom edge.
- Step, Speed in the middle. Speed shows a Turtle icon at 1×, Rabbit icon at 2× and 4×, plus the text `1× / 2× / 4×`.
- Reset: smaller, separated by a gap (and placed last/away), with the same accessible name as today.
- All are `nb-button`s with the new tokens.

### 5.8 Winner banner

Becomes an interactive card (`pointer-events: auto`): trophy, headline, reason, then buttons:
- "Play again" (calls `reset`),
- "Next level" shown only when the Player won against a preset below level 4 (`nextLevelId` from `beltModel.ts`: `L1 -> L2 -> L3 -> L4 -> null`, `CUSTOM -> null`), calling `selectOpponent(next)`.

Keeps `role="status"`/`aria-live`; focus moves to "Play again"? No: moving focus on a timed event can surprise screen-reader users; focus is left alone and the buttons are reachable by Tab.

### 5.9 Tile taps on the board

`TileGrid` keeps R3F `onClick` (R3F already ignores clicks whose pointer moved more than a couple of pixels between down and up; `touch-action: none` on the canvas stops page scrolling). Changes:
- Require `event.delta <= 10` (R3F provides the pixel distance).
- Visual feedback via `animejs` on the tile's mesh ref: a quick scale/emissive pulse on accept; a short horizontal shake plus `showNotice("Not enough room there!")` on reject (`placeStart` returns `false`). The mesh is only touched imperatively; its JSX props stay static (tech rule).
- Outside the sandbox or after turn 0 the tap does nothing and shows nothing; this is expected.
- `GameCanvas` gets `style={{ touchAction: 'none' }}`. A touch notice reaches `editorStore.notice`, not React-state-in-`useFrame`.

## 6. Visual design

### 6.1 Tokens (`:root`; mirrored in `tokens.ts`)

Softer and brighter, still clearly "tappable".

```css
:root {
  /* Ink and surfaces */
  --ink: #1f2430;            /* softer than #111 */
  --canvas: #fff9ef;
  --surface: #ffffff;
  --surface-2: #f3efe6;
  --tile-empty: #e8ecef;

  /* Species (kept in sync with the 3D scene) */
  --player: #00e5ff;  --player-body: #00b8d4;
  --enemy:  #ff5252;  --enemy-body:  #ff1744;
  --lock: #ff0055;    --go: #3ddc84;    --peek: #ffea00;

  /* Sticker categories (cards, slots, D-pad accent) */
  --cat-see:     #ffe27a;   /* Frog Peek, Far Scope, Dizzy Peek */
  --cat-hit:     #ff9eb5;   /* Mega Bonk */
  --cat-move:    #8ee3b0;   /* Rocket Hop, Chase Hop */
  --cat-make:    #c9b6ff;   /* Clone Egg */
  --cat-protect: #a9d6ff;   /* Hidey Shell */

  /* Shape */
  --border: 2px solid var(--ink);
  --radius-sm: 12px; --radius-md: 18px; --radius-lg: 26px;
  --shadow: 0 3px 0 var(--ink), 0 8px 16px rgba(31, 36, 48, 0.14);
  --shadow-pressed: 0 1px 0 var(--ink), 0 2px 6px rgba(31, 36, 48, 0.12);
  --shadow-lifted: 0 6px 0 var(--ink), 0 14px 22px rgba(31, 36, 48, 0.2);

  /* Size */
  --touch: 56px;                         /* coarse pointers */
  --gap: 8px;
  --fs-sm: 0.875rem;  /* 14px minimum */
  --fs-md: 1rem;      /* 16px: text children must read */
  --fs-lg: 1.25rem;  --fs-xl: 1.75rem;

  /* Motion */
  --t-fast: 120ms;  --t-med: 200ms;  --t-slow: 250ms;
  --ease-pop: cubic-bezier(0.34, 1.56, 0.64, 1);
}
@media (pointer: fine) { :root { --touch: 48px; } }
```

Font stack: `ui-rounded, 'SF Pro Rounded', 'Nunito', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif` (no downloads; Nunito only if the user has it).

`src/ui/stickerStyle.ts` maps every `StickerType` to a category using `Record<StickerType, StickerCategory>`, so adding a sticker type to the core catalog is a compile error until it is styled.

The category colors are pastel; all text on them is `--ink`, which is high contrast on these fills. Exact ratios are measured during task 12 with a small script (Req 8.3 requires 4.5:1 for text and 3:1 for non-text); any failing pair is adjusted then.

### 6.2 Components

- **Button (`nb-button`)**: 2px ink border, `--radius-md`, resting `--shadow`, `:active` translates 2px and uses `--shadow-pressed`, `:disabled` 45% opacity with dashed border (not only fade), `:focus-visible` 4px `--peek` ring with ink inner line.
- **Slot**: square, `--radius-md`, filled with its category color, emoji 2rem, direction arrow as a rounded badge bottom-left (22px, white fill, ink border), run-order number top-left, ▼ "runs next" marker above (not inside the corner), selected = lifted + check + grip.
- **StickerCard**: category color header strip, emoji 1.8rem, name 14px bold, two lines allowed so names are never clipped (current `0.62rem` nowrap is removed).
- **Empty slot**: dashed outline, number only.
- **Toast**: bottom center above the Controls (portrait) / above the dock panel (landscape), `--radius-lg`, "Changed! [Undo]" with a countdown ring on the button for the 5 s.
- **Sheet**: `--radius-lg` top corners, soft backdrop `rgba(31,36,48,.45)`.

### 6.3 Motion

All CSS keyframes/transitions, all disabled or reduced in a single `@media (prefers-reduced-motion: reduce)` block:
- `wobble` (500 ms, ±4° rotate with decay), `pop` (add; 200 ms scale 0.7 to 1.08 to 1 with `--ease-pop`), `shake` (not allowed; 250 ms), `slot-next` pulse, `slot-search` pulse (existing), `toast-in/out`, `sheet-in`.
- With reduced motion: no wobble/pop/shake; the lifted look, outlines and checks carry the feedback; drags move without easing.

## 7. Touch and platform handling

- `index.html`: `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`. Pinch-zoom is **not** disabled through the meta tag (accessibility); instead `touch-action: manipulation` on `html` stops double-tap zoom, `touch-action: none` on the canvas and draggable items stops pinch/pan there, and a small `gesturestart` `preventDefault` on `document` stops iOS Safari's page pinch inside the app shell. If pinch-zoom still leaks through on a real iPad this is recorded as a known gap (cannot be verified in this environment).
- `html, body, #root { overscroll-behavior: none; }`, `-webkit-user-select: none` on controls, `-webkit-touch-callout: none` on stickers.
- Use `dvh`; no `vh`. Safe-area padding on the layout root.
- No `:hover` rules that change layout or reveal function. `@media (hover: hover)` may add a subtle hover tint for mouse users only.
- Pointer type awareness: the same code handles mouse, touch, pen via Pointer Events. `pointerType` is not branched on except to choose `--touch` through media queries.

## 8. Accessibility

- Every control keeps `aria-label`/state. New: `role="toolbar"` + `aria-label` on the popover, `aria-live="polite"` on the Nudge and Toast, `<dialog>` with `aria-labelledby` for the sheet.
- Drag is never the only way: Move left/right and Remove buttons exist in the popover; Toybox taps append (Req 9.2).
- Keyboard: Tab order = Header, Belt, Toybox, Sandbox, Controls; D-pad arrow keys; Escape closes popover/sheet/clears selection (single handler on the dock).
- Selection, active level, active direction: shape/outline plus check, never color alone.
- Text sizes per section 6.1.

## 9. Store additions (`src/store`)

1. `beltModel.ts` (pure, tested):
   - `insertAt<T>(items, index, item): T[]` (index clamped to `0..length`).
   - `moveToIndex<T>(items, from, to): T[]` (remove then insert; unchanged copy for invalid input). The existing neighbour-only `moveSticker` stays for the Move buttons.
   - `nextLevelId(id: OpponentId): OpponentId | null`.
2. `useGameStore.ts`: no behavioural change. `OpponentId` is already exported. If Undo of a facing change needs the previous value, it is read from `facing[species]` in the UI before applying; no new action required.
3. `editorStore.ts` and `undoModel.ts`: new, UI-only.

## 10. Testing

Vitest, node environment, pure modules only (no component tests; the project has no DOM test library and adding one is out of scope, Req 9.3):

| File | Cases |
| --- | --- |
| `dragModel.test.ts` | threshold exactly at/below/above 8px; `nearestSlot` for one row and a 3×2 grid; `resolveDrop` for MOVE same index (NONE), MOVE to other, INSERT at end/middle, INSERT when full (NONE), TRASH when allowed/blocked at 2, far away (NONE) |
| `popoverPlacement.test.ts` | prefers above; falls to left when above is blocked; keepClear respected; clamps to insets; fallback when nothing fits |
| `undoModel.test.ts` | capture, coalesce same kind/species keeps original `previous`, different kind replaces, expiry |
| `beltModel.test.ts` (extended) | `insertAt`, `moveToIndex` (forward, backward, invalid), `nextLevelId` chain |
| `editorStore.test.ts` | select/clear, wobble token bumps, selection invalid after matchId change without re-select |
| `stickerStyle.test.ts` | every `STICKER_TYPES` entry has a category |

Existing tests (`useGameStore.test.ts`, `beltModel.test.ts`, `viewModel.test.ts`, scene tests) must keep passing; any that must change get a comment saying why. `needsRestartWarning` tests are removed together with the function if it becomes unused.

Manual verification checklist (recorded in the final task): desktop mouse; keyboard only; iPad Safari portrait and landscape (or Safari/Chrome device emulation with touch and the closest equivalent; real-device behaviour that cannot be reproduced is listed as unverified); reduced-motion setting; sizes 1366×768, 1024×768, 768×1024, 390×844.

## 11. Risks and decisions

| Risk | Decision |
| --- | --- |
| Pointer capture / gestures differ on iOS Safari | `touch-action: none` on draggables, `setPointerCapture`, cancel on `pointercancel`; manual iPad check in final task, otherwise listed as unverified |
| Native `<dialog>` support | Safari 15.4+, Chrome 37+; acceptable for current iPads. Escape and focus trap come for free |
| Container query units (`cqw`) | Safari 16+; a `min()` fallback with `vw` is declared first for older engines |
| Popover covering board | Acceptable, short-lived and non-modal; Toybox/controls are in `keepClear` |
| Wobble vs other slot animations | Wobble owns the transform; others use outline/pseudo-element/inner badge only |
| Undo + `matchId` selection | Selection is re-established after edit/undo the same way `keepSelected` works today |
| Large single change | Tasks are ordered so the app compiles and plays after every step (tokens first, then dock pieces, then drag, then header/controls) |

## 12. Out of scope (recap)

Engine changes (see `docs/ui-revamp-findings.md`), final art/audio, new gameplay rules, persistence, new runtime dependencies.

## 13. As built: where the implementation differs from sections 1 to 12

The design above was the plan; these are the differences that matter.

- **Files stay flat** in `src/ui/` (no `layout/`, `header/`, `dock/` folders). The drag code is in `src/ui/drag/`. The list in section 2 is still correct about which components exist.
- **Undo toast** is at the **top-left of the arena**, not bottom-centre. At the bottom it collided with the popover in portrait.
- **Trash zone** is drawn over the message area above the belt (the `.nudge` rect), only while a slot is dragged; it is not in the belt row.
- **Live preview while dragging** was added after review (see the note under 5.2): stickers slide to show the result, a dashed gap marks the landing slot, run-order numbers update, the slide runs only while previewing (`.belt--previewing`), and `hoverIndex` was replaced by `resolveDropSticky` + `previewLayout`.
- **Long-press** is 550 ms (the design said 400). At 400 ms a slightly slow tap showed the description instead of adding.
- **Sandbox panel** has no "Sandbox" title, and the start facing is a row of four buttons (left, up, down, right) rather than a 3×3 cross, to keep the panel to three single-line rows. `DirectionPad` supports both layouts (`layout="cross" | "row"`).
- **Speed icons** are walk, run, rabbit (the icon set has no turtle). The Play button gently pulses on a fresh match.
- **Dock sizing:** the side panel is `clamp(440px, 42vw, 500px)` (design: 360 to 460) so the belt stays on one row next to a scrollbar; in portrait the dock may take up to 62dvh and the arena keeps at least 34dvh (design: 55 and 40).
- **Direction badge** sits on the slot's corner (it covered the emoji inside the slot); the scroll area has padding so the overhang is not clipped.
- **Popover** keeps clear of `.toybox`, `.controls` and `.sandbox` (`data-keep-clear`) and of the header (its bottom edge is used as the top inset). It takes keyboard focus only after it has been placed.
- **Badge pop** happens only when the same sticker changes direction (not when a different sticker lands in the slot).
- **Tile taps** use R3F's `event.delta <= 10`; accepted taps pulse the tile and refused taps shake it and show a notice, all by animating the mesh through `animejs` refs.
- **Removed:** `needsRestartWarning` (and its test), `RestartWarning`, `SlotActions`, `StickerDock`, `FacingSwitch`, `SpeciesSwitch`, `PatienceStepper`, the text-arrow helpers in `directions.ts`.
- **Contrast:** all text passes (lowest 4.86:1). Player cyan against the cream canvas is 1.47:1 on its own, so each use also has a dark outline plus a number or label; the 3D scene colors are fixed by the earlier spec.

## 14. Regression checklist (bugs found while building this)

Each bug below was found in a browser, fixed, and is now guarded. "Unit" means `src/ui/styleContract.test.ts` (reads the stylesheet and sources as text, and fails if the specific cause comes back). "Browser" means it needs a real browser to see; it was checked by a temporary script (Chrome with touch emulation, landscape 1024×768, portrait 768×1024, and reduced motion) and should be re-checked by hand after changes to the dock, belt or drag code.

| # | Bug | Cause | Guard |
| --- | --- | --- | --- |
| U1 | Direction badge / selected check clipped | scroll area clipped corner overhang | Unit (`.dock__scroll` has padding); Browser (badge inside the scroll area) |
| U2 | Popover over the header | placement ignored header height | Unit (`headerBottom` used); Browser (popover top below header, landscape and portrait) |
| U3 | Dock height jumped with a 2-line description | description area not reserved | Unit (`.nudge__caption` min-height); Browser (dock height equal before/after select and add) |
| U4 | Slightly slow tap showed the description instead of adding | long-press at 400 ms | Unit (`LONG_PRESS_MS` between 500 and 800); Browser (quick tap adds, a hold of 550 ms or more does not) |
| U5 | Enter on a slot did not focus the popover | focusing a hidden element | Unit (focus waits for `placed`); Browser (Enter, arrow, Enter, Escape returns focus) |
| U6 | Belt wrapped to 2 rows; 8th Toybox card alone | scrollbar narrowed the content | Unit (Toybox min width 76px); Browser (belt one row at 1024×768, eight cards one row at 768×1024) |
| U7 | Sandbox panel below the fold | panel too tall | Browser (panel bottom above the controls in landscape and portrait; every visible button at least 56px) |
| U8 | Stickers slid after a drop | transition always on | Unit (no transition on `.belt__item`; only under `.belt--previewing`; reduced motion covers it); Browser (at release: no running transitions, no offsets, no leftovers) |
| U9 | Badge popped after a reorder | any direction difference counted | Unit (pop class is conditional); Browser (no pop at release, still one pop when the same sticker's direction changes) |

Pure logic regressions (preview vs real edit for every move and insert, sticky targets, undo merging, popover placement) are covered by ordinary unit tests next to the code.
