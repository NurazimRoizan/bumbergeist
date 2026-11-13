> **Partly superseded by kid-friendly-ui-revamp.** The dock layout, slot actions, restart warning and Toybox described here were replaced (select a slot to get a floating popover, one-tap direction, Undo instead of the restart prompt, drag and drop). The sticker catalog now has 8 stickers, not 7. Kept for history.

# Design: Sticker Belt & Toybox UI

Covers `requirements.md` in this folder. Builds on the store from `game-board-playback`; `src/core` is not changed.

## 1. Architecture

```
 ui/ (DOM, new)                          store/                         core
 ───────────────                         ───────                        ────
 StickerDock ─┬─ Toybox  ──addSticker──▶ useGameStore ──setBelt──▶ engine validates, resets
              ├─ Belt    ──removeStickerAt─▶  (existing actions)
              ├─ RestartWarning (replaces Toybox row while a confirmation is open)
              └─ caption / hint line
 Controls (existing)                     selectors.ts (new primitives) ◀── beltModel.ts (pure helpers)
```

Rules respected:
- The UI never holds its own copy of the belt. It reads `sim.species.PLAYER.belt` through primitive selectors and writes only through `addSticker` / `removeStickerAt`.
- The only local UI state is the pending edit (for the restart warning) and the caption sticker. Neither is animated.
- No R3F, no `useFrame`, no animejs in this spec.

## 2. Files

```
src/ui/
  StickerDock.tsx     # composes everything; owns pending edit + caption state
  Toybox.tsx          # 7 sticker buttons
  Belt.tsx            # 6 slots + "Critter Size" counter
  RestartWarning.tsx  # "This restarts the match!" with Restart / Keep playing
src/store/
  beltModel.ts        # pure helpers (no React): slots, size text, hammer, warning rule, next slot
  beltModel.test.ts
  selectors.ts        # + selectBeltKey, selectBeltLength, selectHasHammer, selectNextSlot
  selectors.test.ts   # + tests for the new selectors
src/index.css         # + dock layout and slot/toybox styles
src/ui/AppLayout.tsx  # dock renders <StickerDock/> and <Controls/>
```

`StickerType` and `STICKER_CATALOG` / `STICKER_TYPES` come from the `src/core` barrel.

## 3. Pure helpers (`src/store/beltModel.ts`)

```ts
const SLOT_COUNT = MAX_BELT_LENGTH;                 // 6, from core

interface SlotModel { position: number /* 1..6 */; type: StickerType | null; }

buildSlots(types: readonly StickerType[]): SlotModel[]     // always 6 entries, null for empty
canAddSticker(length: number): boolean                     // length < MAX_BELT_LENGTH
canRemoveSticker(length: number): boolean                  // length > MIN_BELT_LENGTH
critterSizeText(length: number): string                   // "Critter Size: 3 Tiles", "1 Tile" for 1
hasHammer(types: readonly StickerType[]): boolean
needsRestartWarning(playback: PlaybackState): boolean      // 'playing' | 'paused' -> true
nextSlotIndex(sim: SimulationState): number | null         // see below
```

`nextSlotIndex`: the first id in `sim.turnQueue` whose critter belongs to `PLAYER` is the next Player Critter to act; return its `pc`. With no living Player Critter, return `null`. A fresh match gives `0` (Slot 1), which satisfies Requirement 8.4. Because every Player Critter shares one belt, `pc` is always a valid slot index.

`paused` always means "at least one tick happened" (Pause comes from `playing`; Step moves `idle` to `paused` after a tick), so `needsRestartWarning` needs only the playback state.

## 4. Selectors (`selectors.ts`)

All return primitives so components re-render only when their value changes:

| Selector | Returns | Used by |
|---|---|---|
| `selectBeltKey` | the Player belt types joined with `,` (a string) | Belt, Toybox, hint: split with `useMemo` to get the list |
| `selectBeltLength` | `number` | counter, disabled flags |
| `selectHasHammer` | `boolean` | hint |
| `selectNextSlot` | `number` (or `-1` for none; avoids `null` vs `number` mixing and keeps equality cheap) | Belt highlight |

Splitting a string back into `StickerType[]` is safe because the string comes from the engine's own belt types; a small typed helper `parseBeltKey(key): StickerType[]` in `beltModel.ts` filters through `STICKER_TYPES` so no cast is needed.

## 5. Components

### `StickerDock`
Local state:

```ts
type PendingEdit = { kind: 'ADD'; type: StickerType } | { kind: 'REMOVE'; index: number };
const [pending, setPending] = useState<PendingEdit | null>(null);
const [wasPlaying, setWasPlaying] = useState(false);
const [captionType, setCaptionType] = useState<StickerType | null>(null);
```

`requestEdit(edit)`:
1. If `!needsRestartWarning(playback)`: apply immediately via `addSticker` / `removeStickerAt`.
2. Else: remember `wasPlaying = playback === 'playing'`, call `pause()` when playing, and set `pending = edit`.

`confirm()`: apply the pending edit (store action resets to `idle`), clear `pending`.
`cancel()`: clear `pending`; if `wasPlaying`, call `play()`.

Safety: if `playback` changes to `idle` or `finished` while a confirmation is open (e.g. the user cannot press Reset because controls remain usable), the effect clears `pending`. Controls stay enabled during a confirmation; Reset therefore also resolves it.

Layout, top to bottom: status line (hint, or caption, fixed height) / Belt row with counter / Toybox row (replaced by `RestartWarning` while `pending !== null`) / Controls.

### `Toybox`
Seven `<button class="nb-button sticker-button">` in `STICKER_TYPES` order: emoji (aria-hidden), short name under it (catalog `name`), `aria-label="Add Frog Peek"`. `disabled` when `!canAddSticker(length)` or a confirmation is open. `onPointerEnter`, `onFocus`, and `onPointerDown` set the caption sticker.

### `Belt`
A `<ol class="belt">` with 6 `<li>`. Filled slot: `<button class="nb-button slot">` showing the emoji and its position number; `aria-label="Slot 2: Mega Bonk. Remove"`; `disabled` when `!canRemoveSticker(length)` or a confirmation is open. Empty slot: a non-interactive `<span>` outline with the position number. The slot matching `selectNextSlot` gets `slot--next` (thicker 6px yellow outline plus a small "next" triangle marker, so it does not rely on color). Beside the row: `<span class="critter-size">` with `critterSizeText(length)`.

### `RestartWarning`
`role="alertdialog"` region with `aria-labelledby`, text "This restarts the match!", and two buttons: **Restart** (`nb-button`, 64px+) and **Keep playing**. Focus moves to Restart when it mounts (`useEffect` + ref). `Escape` triggers cancel. No `window.confirm`.

### Status line
Fixed height of 2 lines. Priority: no-hammer hint (`role="status"`, shown when `!selectHasHammer`) takes the first line; the sticker caption (the engine `tooltip`) takes the second. Both lines always reserve their height so the layout never jumps.

## 6. Layout (`index.css`)

The global 10 / 55 / 35 split is unchanged. The dock becomes a grid:

- **Portrait / narrow** (`aspect-ratio < 1`): single column: status line, Belt row, Toybox row (wraps to 2 rows if needed), Controls.
- **Landscape** (`min-aspect-ratio: 1/1`): two columns: left column holds status / Belt / Toybox (7 buttons fit in one row at 64px + gaps), right column holds Controls in a 2×2 grid. This keeps the dock within about 270 px on an iPad landscape height (768 px), where 35% is about 269 px.
- Buttons never shrink below 64×64 px. If a very short window cannot fit, the Toybox wraps instead and the dock content gets `overflow: hidden` rather than scrolling (the requirement is no page scroll); this is checked manually.
- Styling reuses `nb-button` and the tokens. New classes: `.sticker-button`, `.belt`, `.slot`, `.slot--empty`, `.slot--next`, `.critter-size`, `.dock__status`, `.restart-warning`.
- Any slot pop-in animation is CSS-only and disabled under `prefers-reduced-motion`.

## 7. Testing

- `beltModel.test.ts` (Vitest, no DOM): `buildSlots` for 2, 3, 6 stickers and duplicates; `canAddSticker` / `canRemoveSticker` at 2 and 6; `critterSizeText` for 1, 2, 6; `hasHammer`; `needsRestartWarning` for all four playback states; `parseBeltKey` round trip; `nextSlotIndex` for a fresh match, after some Steps (pc advances and loops), with the first queued Critter being the Enemy, and with no living Player Critter.
- `selectors.test.ts`: the four new selectors against real stores (default belt, after `addSticker`, after `removeStickerAt`, after a few `step()` calls).
- Component behavior (warning flow, disabled states, focus) has no unit tests: the project has no DOM test environment. It is verified manually via `npm run dev`; the decision logic that matters is in the tested pure helpers.

## 8. Decisions & trade-offs

| # | Topic | Decision |
|---|---|---|
| D1 | Confirmation dialog | Inline, in place of the Toybox row. Same height, so no layout jump; no native `confirm`, which is poor on iPad and for kids. |
| D2 | Pause while warning | A running match pauses while the warning is open, and **Keep playing** resumes it, so reading the warning does not cost game time. |
| D3 | Reset during a warning | Controls stay enabled; Reset resolves the warning (an effect clears `pending` when playback becomes `idle`). |
| D4 | Warn in `finished`? | No. The match is over; editing just starts a new one. |
| D5 | Where the pending edit lives | Local `useState` in `StickerDock`, not the store, because it is purely presentational and is not shared. |
| D6 | Selector for a list | A joined string primitive instead of an array, so Zustand's `Object.is` equality works without a custom comparator. |
| D7 | Next-slot owner | First Player Critter in the turn queue, matching what will actually act next among Player Critters. |
| D8 | Names | Use the catalog `name` as the short name; if any wraps badly at 64 px, shorten via CSS (`font-size`) rather than editing engine text. |
| D9 | Final art | Emoji stay; swapping to the SVGs from `docs/assets-required.md` later only touches the icon rendering in `Toybox` and `Belt`. |

