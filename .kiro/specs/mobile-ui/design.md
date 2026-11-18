# Design: Mobile UI (portrait phones)

> **Update (D36-D41):** sections 3.2 (bands), 3.3 (budget), 3.6 (tray) and 3.10 (overlays) are superseded. Bands now: header 94 px, arena (the rest, 62 to 73%), sandbox tab bar 48 px (sandbox only), belt strip 74 to 84 px, control bar 73 px. The picker panel (PickerPanel.tsx: header 44 px, then the cards or the direction cross) floats over the bottom of the arena inside .overlay-stack and takes no layout space, so the 3D canvas never resizes when it opens. Open state is UI-only in editorStore (pickerOpen, pickerSeen, directionOpen). SlotEditor is the cross only; Remove is the badge in Belt.tsx; Move left/right are hidden buttons (SlotMoves). Sheets use BottomSheet.tsx (D40). The levels sheet, the sandbox settings and later the home-and-settings sheet share it.

## 1. Current state (measured)

`AppLayout` is `header / main.arena / footer.dock`, where the dock is `dock__scroll` (belt, caption, sticker cards, popover) plus `Controls`. On portrait screens the canvas gets about 34% of the height and the dock gets the rest, but the belt and the cards live inside the scrolling part of the dock, so on a 360 x 740 phone only 127 px of 597 px are visible (see requirements, introduction). The slot popover is positioned over the arena. `.header` wraps to two or three rows (126 to 170 px). Existing responsive rules: `@media (min-aspect-ratio: 1/1)` (landscape side panel), `@media (max-aspect-ratio: 1/1)` (levels sheet at the bottom), and one `@media (max-width: 520px)` header tweak.

## 2. What limits the board (why layout, not zoom)

`cameraFit.ts` fits the 8 x 8 board plus the tallest badge into the canvas with a 5% margin. In portrait the canvas is wider than it is tall only slightly, so the binding side is the width. Numbers from the same math (fov 40, tilt 35 degrees):

| Canvas (W x H) | Front-row tile | Back-row tile | Board height on screen |
| --- | --- | --- | --- |
| 360 x 263 (0.73 x W) | 36 px | 25 px | 200 px |
| 360 x 324 (0.9 x W) | 37 px | 27 px | 210 px |
| 360 x 360 (square) | 38 px | 28 px | 215 px |
| 390 x 285 | 39 px | 27 px | 217 px |
| 390 x 390 | 41 px | 30 px | 233 px |

A taller canvas buys almost nothing (about 2 px per tile). With a flatter tilt the back rows grow and the front rows stay put: at tilt 15 degrees and a canvas 0.9 x W tall, 360 px gives 37 px front and 31 px back. Nothing changes the 37 to 41 px ceiling except zooming in. So:

- the arena only needs about `0.73 x width` of height (263 px at 360, 285 px at 390); extra height should go to the dock;
- the camera is left alone in this spec (open question 1).

## 3. Layout

### 3.1 Switching

Pure CSS, one media query: `@media (max-aspect-ratio: 1/1) and (max-width: 640px)`. A pure helper `isPhoneLayout(width, height)` in `src/ui/phone/phoneLayout.ts` mirrors it for tests and for any code that needs to know (for example to pick the canvas pixel ratio). The CSS and the helper share one exported constant for 640. No user-agent sniffing.

### 3.2 Bands

The app is a column of five bands that fill `100dvh` exactly (inside the safe area):

```
+---------------------------+  header      auto   2 rows   (about 84 px)
| Level v  Round 0/60   (o) |
| [3 | 3]   No target yet   |
+---------------------------+  arena       flex   >= 0.7 x width, >= 36% of height
|                           |
|        the 3D board       |
|                           |
+---------------------------+  belt strip  auto   6 slots x 52..64 px
| [1][2][3][ ][ ][ ]        |
+---------------------------+  tray        auto   sticker grid OR slot editor
| Critter Size: 3 Tiles     |
| [Peek][Scope][Dizzy][Bonk]|
| [Egg ][Shell][Rocket][Hop]|
+---------------------------+  control bar auto   56..64 px + safe-area bottom
| [   Play   ][Step][1x][Rst]|
+---------------------------+
```

A CSS grid does this: `grid-template-rows: auto minmax(var(--arena-min), 1fr) auto auto auto`. The arena takes what is left; the belt strip, tray and control bar have fixed content heights that scale a little with the viewport height (`clamp()` on slot and card sizes), so on a tall phone cards and buttons grow and the extra height does not pile up in the arena.

### 3.3 Height budget (to check, not to hard-code)

| Band | 360 x 640 | 390 x 844 | How it is sized |
| --- | --- | --- | --- |
| Header | 84 | 88 | two rows: 48 + 28 + padding |
| Arena | 234 (37%) | 330 to 400 | what is left; the board needs about 0.73 x width |
| Belt strip | 64 | 72 | slot `clamp(48px, 15vw, 64px)` |
| Tray | 182 | 240 | cards `clamp(72px, 21vw, 88px)`; 2 rows plus caption |
| Control bar | 72 | 80 | 56 to 64 px buttons plus padding and the safe-area bottom |

At 360 x 640 the arena just meets the 36% requirement; this is the tightest case and decides the minimum sizes. If the real minimum phone is larger (open question 3), the budget loosens.

### 3.4 Header

Row 1: level button (shortened to "Lv 1 Sleepyhead" with the chevron), the round counter with its thin progress bar, the theme toggle (48 x 48). Row 2: the territory bar (28 px high, takes the width left) and the lock chip as a compact pill. If row 2 does not fit at 360, the lock chip moves to a small overlay at the top corner of the arena (requirement 7.4, open question 6). The sound toggle (themed-audio) joins row 1 when it exists; the header must have a free slot for it, so row 1 uses `flex` with the level button shrinking first.

### 3.5 Belt strip

The same `Belt` component, restyled for the phone layout: slots become `clamp(48px, 15vw, 64px)` squares in one row (`6 x 52 + 5 x 6 = 342 px` fits 360). The direction badge and the order number stay, smaller. The round marker (the white triangle above the next slot) sits above the strip with a fixed 12 px of room. The strip is no longer inside `dock__scroll`; it is its own grid band. In the sandbox the second belt (the enemy's) follows the same strip (the existing tab switch picks which belt is shown), so the strip height does not change.

### 3.6 Tray

One band, two contents, swapped by the existing selection state (`editorStore.selection`):

- **Nothing selected:** the sticker grid (`Toybox`), 4 columns x 2 rows, no inner scroll, with the caption above.
- **A slot selected:** the slot editor. It replaces the popover on the phone layout (the popover component stays for wider screens). Layout: the direction pad as a 3 x 3 cross of 48 px buttons on the left (144 x 144), and on the right a 2 x 2 block: Move left, Move right, Remove and Done (Done is the large green one). Total about 150 px plus the caption line, so it fits the same 182 px as the grid. It uses the same belt-model functions the popover uses; only the container and layout differ. Focus moves into it on open, and Escape or Done closes it and returns focus to the slot.

Why a swap and not a sheet: a sheet that slides over the arena would cover the board that the player is building for. The swap keeps the board, the belt and the controls where they are, and the arena never changes size, so the 3D canvas does not refit while editing.

Selecting by tapping the empty belt area, or tapping outside the editor, clears the selection (the existing `KEEP_SELECTION` rule already does this for the popover).

### 3.7 Control bar

Four buttons in a row at the bottom: Play (flex 2), Step, Speed, Reset (flex 1 each), 56 to 64 px high, bottom padding `calc(8px + env(safe-area-inset-bottom))`. Play keeps its green and glow. The existing `Controls` component renders the same buttons; on the phone layout its container becomes a single non-wrapping row. The undo toast floats above the control bar, left of centre, so it never covers Play.

### 3.8 Drag on touch

`DragLayer` and `dragController` already follow the pointer and register drop targets. On touch, the drag must not start a page scroll: the cards and slots get `touch-action: none` while a drag is active, and the page itself is not scrollable at all (see 3.9), so there is nothing to scroll. The existing long-press or move threshold for starting a drag is checked on a real device in task 7; this spec changes it only if the check fails.

### 3.9 Page behavior

- `html, body, #root { height: 100dvh; overflow: hidden; overscroll-behavior: none; }` on the phone layout.
- `touch-action: manipulation` on the app (removes the double-tap zoom and the 300 ms delay) and `touch-action: none` on the canvas (the board is not scrolled or pinched; if zoom is added later it changes here).
- Safe-area padding on the header (top) and the control bar (bottom), and left and right on both.
- `viewport-fit=cover` is already set in `index.html`. The meta tag stays without `user-scalable=no`, so the browser's accessibility zoom still works (open question 4).
- The 3D canvas already refits on resize through `CameraRig`; the dynamic viewport changing when the address bar moves triggers that same refit.

### 3.10 Overlays

| Overlay | Phone rule |
| --- | --- |
| Levels sheet | already a bottom sheet in portrait; add `max-height: calc(100dvh - safe areas - 24px)` with an inner scroll, and rows at least 56 px |
| Winner banner | max width `calc(100vw - 24px)`; buttons 56 px high; sits over the arena only, so the belt strip and controls stay usable |
| Sandbox panel | becomes part of the tray area (its tabs above the belt strip) or an inner-scrolling sheet; decided in task 3.4 after looking at it |
| Undo toast | above the control bar, 48 px high |
| Nudge bubble | anchored to the element it points at, clamped inside the safe area |

## 4. Canvas pixel ratio

`Canvas` gets `dpr={[1, 2]}` (R3F clamps the device pixel ratio to that range). A 3x phone then renders 4 times the pixels instead of 9 and looks almost the same, since the scene is soft-shaded. This applies to all screens; desktop screens are 1x or 2x anyway.

## 5. Zoom options (for the owner, open question 1)

| Option | What changes | Gain at 360 px wide | Cost |
| --- | --- | --- | --- |
| A. None (recommended for now) | Nothing | 0 | The board stays 36 px (front) and 25 px (back) per tile |
| B. Phone tilt 15 to 25 degrees | `CAMERA_TILT_DEG` per layout | Back row 25 to 29 to 32 px | Camera change; the board gets taller, so the arena needs about 0.9 x W |
| C. Focus or pinch zoom | New camera control and a reset | Any size | Whole board no longer visible; conflicts with touch drags; more to test |

A and B can be combined later; C needs its own small spec.

## 6. Components and files

| File | Change |
| --- | --- |
| `src/index.css` | the phone media query with the grid, header, belt strip, tray, control bar and overlay rules; no raw colors (the style contract test still applies) |
| `src/ui/AppLayout.tsx` | split `dock` into belt strip, tray and control bar elements (same components, new wrappers) |
| `src/ui/Dock.tsx` | export `BeltStrip` and `Tray` pieces; the existing `Dock` keeps working for wider layouts |
| `src/ui/SlotEditor.tsx` (new) | the phone slot editor, using the belt model |
| `src/ui/phone/phoneLayout.ts` (new, pure) | the 640 constant, `isPhoneLayout`, size helpers; tested |
| `src/scene/GameCanvas.tsx` | `dpr={[1, 2]}` |
| `index.html` | no change expected (the viewport tag is already right) |

`src/core` is not touched, and the store contract stays: the new components read and write the same stores.

## 7. Testing

- **Pure tests** (Vitest, node): `isPhoneLayout` at the boundary sizes; the slot-size and card-size clamp functions if they exist in code.
- **Scripted visual check** (puppeteer with mobile emulation, in `%TEMP%\shots`): per size and theme, record the rectangles of header, arena, belt strip, tray, control bar and every button, and assert the numbers in the requirements (arena share, button sizes, nothing outside the viewport, page not scrollable); keep the screenshots for the owner.
- **Touch check**: tap a slot, tap a card, tap Done, drag a card to a slot, with `page.touchscreen`.
- **Real phone**: the owner's phone over the local network (`vite --host`) or the deployed build; a checklist of the same actions plus rotation and address-bar behavior.

## 8. Risks

| Risk | Mitigation |
| --- | --- |
| 360 x 640 is too tight for the tray plus the arena | the budget in 3.3 shows it just fits; if the owner's smallest phone is bigger, relax; if not, cards can drop to 68 px, or the sandbox/second row can scroll horizontally |
| The slot editor at 150 px is cramped | it has two columns of 48 px buttons; prototyped first (task 1.2) and approved by the owner before the rest is built |
| Drag on touch conflicts with taps | the check in 7.3 and the existing pointer-based drag layer; fix only if it fails |
| A phone's browser chrome moves | `dvh` plus the camera refit; tested by resizing the viewport in the script |
