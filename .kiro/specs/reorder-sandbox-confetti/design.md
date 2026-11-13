> **Partly superseded by `kid-friendly-ui-revamp`.** The component layout (`StickerDock`, `SlotActions`, `SpeciesSwitch`, `RestartWarning`) no longer exists; see `Dock`, `SlotPopover`, `SandboxPanel` and the drag modules instead. Kept for history; the new spec and the code are the source of truth.

# Design: Sticker Reordering, Custom Sandbox Enemy Belt & Confetti

Covers `requirements.md` in this folder. Builds on `game-board-playback` and `sticker-belt-ui`. `src/core` is not changed.

## 1. Architecture

```
 ui/ (DOM)                                    store/                            core
 ──────────                                   ───────                           ────
 StickerDock ─┬─ SpeciesSwitch (CUSTOM only)  useGameStore
   (edit target, selection, pending edit)     ├─ setSpeciesBelt(species, types) ─▶ setBelt / setCustomEnemyBelt
              ├─ Belt (species, selection)    ├─ matchId (new, +1 per fresh match)
              ├─ SlotActions  ◀▶🗑 (replaces Toybox row while a slot is selected)
              ├─ Toybox / RestartWarning      selectors.ts  (selector factories per species)
 Confetti (in <main class="arena">)           beltModel.ts  (pure: moveSticker, appendSticker, removeAt, nextSlotIndex(sim, species))
   └─ confettiPlan.ts (pure)
```

Rules respected:
- Belt edits are computed by pure helpers from the current types, then sent through one store action. The UI still keeps no copy of any belt.
- Confetti pieces are plain DOM elements created and animated imperatively with `animejs`. No React state holds piece data, and nothing runs per frame in React.
- No `useFrame`, no R3F changes.

## 2. Files

```
src/store/
  useGameStore.ts      # + matchId, + setSpeciesBelt(species, types)
  useGameStore.test.ts # + tests for both
  beltModel.ts         # + moveSticker, appendSticker, removeAt; nextSlotIndex takes a species
  beltModel.test.ts    # + tests
  selectors.ts         # + selector factories per species; old PLAYER selectors stay as thin wrappers
  selectors.test.ts    # + tests
src/ui/
  StickerDock.tsx      # edit target, selection, pending edit (extended)
  Belt.tsx             # takes species + selection props
  SlotActions.tsx      # new: Move left / Move right / Remove
  SpeciesSwitch.tsx    # new: Blue Blobs / Orange Spikes toggle with tile counts
  Confetti.tsx         # new: overlay + store subscription
  confettiPlan.ts      # new: pure planConfetti
  confettiPlan.test.ts # new
  AppLayout.tsx        # mounts <Confetti /> inside the arena
src/index.css          # + styles
```

## 3. Store changes

```ts
interface GameStore {
  // existing fields ...
  /** +1 every time a fresh match replaces the current one (reset, opponent, belt edit). */
  matchId: number;
  /** Replaces a species' belt. PLAYER -> setPlayerBelt. ENEMY -> setCustomEnemyBelt (only meaningful in CUSTOM). */
  setSpeciesBelt(species: SpeciesId, types: readonly StickerType[]): void;
}
```

- `matchId` increments inside `applyFreshMatch`. It lets the UI drop a selection after Reset or any belt change without effects.
- `setSpeciesBelt('PLAYER', t)` calls `setPlayerBelt(t)`. `setSpeciesBelt('ENEMY', t)` calls `setCustomEnemyBelt(t)` only when the opponent is `CUSTOM`; otherwise it does nothing. Invalid belts are ignored by the engine as before.
- `addSticker` / `removeStickerAt` remain (tests, other callers); the dock uses `setSpeciesBelt` for add, remove and move so all three share one path.

## 4. Pure helpers (`beltModel.ts`)

```ts
moveSticker(types, from, to): StickerType[]   // swaps adjacent items; unchanged copy for out of range or |from-to| !== 1
appendSticker(types, type): StickerType[]
removeAt(types, index): StickerType[]
nextSlotIndex(sim, species = 'PLAYER'): number | null   // first Critter of `species` in the turn queue
```

All return new arrays and never mutate the input. Length checks (2 to 6) stay in the engine and in `canAddSticker` / `canRemoveSticker`.

## 5. Selectors

Factories returning primitives, in the same style as `selectTiles(species)`:

`selectBeltKeyOf(species)`, `selectBeltLengthOf(species)`, `selectHasHammerOf(species)`, `selectNextSlotOf(species)`, plus `selectOpponentId` (exists) and `selectMatchId`. The factories read `s.sim.species[species].belt`. The existing `selectBeltKey` etc. become one-liners that call the factory with `'PLAYER'`, so earlier tests and callers keep working. Components create each factory result once at module level (`const selectPlayerKey = selectBeltKeyOf('PLAYER')`) so the selector function identity is stable.

## 6. Components

### `StickerDock` state
```ts
const [editTarget, setEditTarget] = useState<SpeciesId>('PLAYER');
const [selected, setSelected] = useState<{ index: number; matchId: number; species: SpeciesId } | null>(null);
const [pending, setPending] = useState<PendingEdit | null>(null);   // extended below
```
- `target = opponentId === 'CUSTOM' ? editTarget : 'PLAYER'`. When the opponent leaves CUSTOM during render, `editTarget` is reset to `PLAYER` (the same "adjust state during render" pattern as the pending edit).
- `selected` is valid only if its `matchId` equals the store's current `matchId` and its `species` equals `target`; otherwise it is treated as null (and cleared during render). That drops the selection after Reset, opponent changes and any applied belt change without an effect.
- `PendingEdit` becomes `{ nextTypes: StickerType[]; keepSelected: number | null }`: the final belt to apply and which index to re-select afterwards. Add, remove and move all build `nextTypes` with the pure helpers, so one code path covers everything.

`requestEdit(nextTypes, keepSelected)`:
1. Without a match in progress: `setSpeciesBelt(target, nextTypes)`; then select `keepSelected` using the new `matchId` read from `useGameStore.getState()`.
2. With a match in progress: pause (if playing), remember `wasPlaying`, set `pending`. **Restart** applies it the same way (and re-selects), **Keep playing** resumes.

### `Belt`
Props: `species`, `selectedIndex`, `onSelect(index)`, `locked`. A filled slot press calls `onSelect` (toggle: pressing the selected slot clears). Slot classes: `slot--next` (existing), `slot--selected` (thicker black border, a raised offset and a ✓ marker, distinct from the yellow next-slot outline). The counter text stays "Critter Size: X Tiles" for the Player; in Custom Sandbox the species switch carries the size (below).

### `SlotActions`
Replaces the Toybox row while a slot is selected. Three 64px+ `nb-button`s with icons and labels: ◀ **Move left** (disabled at index 0), ▶ **Move right** (disabled at the last filled slot), 🗑 **Remove** (disabled at 2 stickers). Escape clears the selection (handled on the dock's `onKeyDown`). Each button calls `requestEdit` with the result of `moveSticker` / `removeAt`. After a move `keepSelected` is the new index; after a remove it is null.

### `SpeciesSwitch`
Shown only when `opponentId === 'CUSTOM'`. Two toggle buttons in the belt row, each a `nb-button` of 64px height with `aria-pressed`: species name and size ("Blue Blobs", "3 Tiles"). The pressed one gets the species color fill. The switch carries the Critter Size text in this mode, so it replaces the separate counter and adds no row (this adjusts Requirement 4.5 and keeps the dock within its height; see 8). Each button's accessible name includes "Critter Size".

### `Confetti`
```tsx
<div ref={overlayRef} className="confetti" aria-hidden="true" />
```
A single `useEffect` subscribes with `useGameStore.subscribe((s) => s.playback === 'finished' && s.sim.winner === 'PLAYER', (celebrate) => ...)`:
- `celebrate === true`: if `matchMedia('(prefers-reduced-motion: reduce)').matches`, do nothing. Otherwise `planConfetti(70, Math.random)` and create one `<span>` per piece inside the overlay (`document.createElement`), set its static style (left, size, color), then `animate(el, { translateX, translateY, rotate, opacity: [1, 1, 0], delay, duration, ease })`. The returned animations are kept in an array.
- `celebrate === false`: cancel the animations and remove every piece immediately. Reset, opponent change, belt change and unmount all flow through this (unmount via the effect cleanup).
The overlay is `position: absolute; inset: 0; overflow: hidden; pointer-events: none; z-index: 50` inside the arena, below the winner banner (z-index 100).

### `confettiPlan.ts`
```ts
interface ConfettiPiece { x: number /*0..1*/; drift: number /*px, -120..120*/; fall: number /*px, 0.7..1.0 of arena height scale factor*/;
  rotation: number /*deg, -720..720*/; size: number /*6..12 px*/; delay: number /*0..600 ms*/; duration: number /*1200..1900 ms*/; color: string }
planConfetti(count: number, random: () => number): ConfettiPiece[]
```
`delay + duration` is at most 2500 ms by construction (600 + 1900). Colors come from the shared `COLORS` tokens. `fall` is a fraction of the overlay height; the component multiplies by `overlay.clientHeight` when starting the burst.

## 7. Layout

- Species switch and counter share the belt row, so the dock height is unchanged. At 1024×768 landscape the belt (about 424 px) plus the switch (about 240 px) fits the left column; on narrower widths the row wraps like the current counter does (dock still fits portrait: 35% of 1024 is about 358 px).
- `SlotActions` has the same height as the Toybox row (64 px), and `RestartWarning` also swaps in there, so the row never changes size.
- The selected slot is distinguished from the next slot by border thickness, offset and marker, not color alone.
- Styles reuse tokens. New classes: `.slot--selected`, `.slot-actions`, `.species-switch`, `.species-switch__button`, `.confetti`, `.confetti__piece`.

## 8. Testing

- `beltModel.test.ts`: `moveSticker` (left, right, bounds, duplicates, out of range, non-adjacent, no mutation), `appendSticker`, `removeAt`, and `nextSlotIndex(sim, 'ENEMY')`.
- `useGameStore.test.ts`: `matchId` increments on reset, opponent change and belt change and not on ticks; `setSpeciesBelt('PLAYER')` applies; `setSpeciesBelt('ENEMY')` applies only in CUSTOM and is ignored otherwise; invalid belts leave state unchanged.
- `selectors.test.ts`: factories for both species, wrappers still equal the PLAYER factory.
- `confettiPlan.test.ts`: count, ranges, 2.5 s cap, palette, determinism, count 0.
- Headless browser check (temporary, not committed) as in `sticker-belt-ui`: select, move, bounds, remove, selection clearing on Reset and opponent change, switch visibility, enemy edits, restart warning on moves, confetti on a Player win (forced by a Level 1 match played at 4x with a hammer belt), none on an Enemy win, removed after Reset.

## 9. Decisions & trade-offs

| # | Topic | Decision |
|---|---|---|
| D1 | Selection storage | Local `useState` in `StickerDock`, validated against `matchId` and species, instead of an effect-based clear. |
| D2 | `matchId` in the store | One new counter, tiny and testable. Alternative (comparing `sim` identity) breaks because `sim` changes every tick. |
| D3 | One code path for edits | Add, remove and move all compute a full `nextTypes` and use `setSpeciesBelt`; the restart warning stores that final belt, so it needs no per-kind cases. |
| D4 | Counter in Custom Sandbox | The species switch buttons show each side's tile count, so no extra row is needed. This adjusts Requirement 4.5 (the counter text names the species via the switch). |
| D5 | Confetti rendering | DOM spans plus `animejs`, not R3F particles: simpler, no WebGL cost, and clearly layered over the board and under the banner. |
| D6 | Confetti trigger | Store subscription on a boolean, not a React effect on state, so it fires once per win and cleanup is the same path as cancel. |
| D7 | Enemy edits outside CUSTOM | `setSpeciesBelt('ENEMY')` is a no-op unless the opponent is CUSTOM, so presets can never be overwritten by accident. |

