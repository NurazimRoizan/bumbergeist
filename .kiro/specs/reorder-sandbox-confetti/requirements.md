> **Partly superseded by `kid-friendly-ui-revamp`.** The slot actions bar (Move / Remove replacing the Toybox), the species switch and the restart confirmation described here were replaced: slot actions are now a floating popover next to the slot, the Toybox stays visible, the sandbox controls are one panel, and edits apply at once with Undo. Drag and drop was added. Kept for history; the new spec and the code are the source of truth.

# Requirements: Sticker Reordering, Custom Sandbox Enemy Belt & Confetti

## Introduction

Three small additions on top of `game-board-playback` and `sticker-belt-ui`:

- **A. Sticker reordering.** Order is the program, so the player must be able to move stickers, not just remove and re-add them.
- **B. Enemy belt in Custom Sandbox.** When the opponent is `Custom Sandbox`, the player can edit the Orange Spikes' belt with the same Belt and Toybox. The store already has `setCustomEnemyBelt` and `customEnemyBelt`.
- **C. Confetti.** A short celebration when the Blue Blobs (the player) win.

Out of scope: audio, drag-and-drop, final art, campaign progression, any change to `src/core`.

Constraints from the project rules apply throughout: strict TypeScript with no `any`; `src/core` stays framework-agnostic and untouched; the UI reads and writes only through the Zustand store; no state updates inside `useFrame`; anything animated with `animejs` is moved imperatively through refs, never bound to reactive props.

## Glossary

- **Edit target**: which species' belt the Belt and Toybox currently edit (`PLAYER` or `ENEMY`).
- **Selected slot**: a filled slot the player tapped, which shows the slot action bar.
- **Slot action bar**: the three buttons shown for the selected slot: Move left, Move right, Remove.

## Part A: Sticker reordering

### Requirement 1: Select a slot

**User Story:** As a player, I want to tap a sticker to pick it, so that I can then move or remove it.

#### Acceptance Criteria

1. WHEN a filled Slot is pressed, THE UI SHALL select it (instead of removing it immediately, as in `sticker-belt-ui`) and show the Slot action bar.
2. WHEN the selected Slot is pressed again, or the Escape key is pressed, THE selection SHALL clear.
3. ONLY one Slot SHALL be selected at a time; the selected Slot SHALL have a clear non-color cue (thicker border plus a marker) that differs from the next-slot highlight.
4. THE selection SHALL clear when the belt changes in any way, when Reset is pressed, or when the opponent changes.
5. EMPTY Slots SHALL not be selectable.

### Requirement 2: Move and remove

**User Story:** As a young player, I want big buttons that move my sticker one place at a time.

#### Acceptance Criteria

1. THE Slot action bar SHALL have three native `<button>`s, each at least 64×64 px with an accessible name: "Move left", "Move right", "Remove".
2. **Move left** SHALL swap the selected sticker with its left neighbor; it SHALL be disabled for Slot 1. **Move right** SHALL swap it with its right neighbor; it SHALL be disabled for the last filled Slot.
3. AFTER a move the selection SHALL follow the moved sticker (it stays selected at its new position), so repeated presses keep moving it.
4. **Remove** SHALL remove the selected sticker (the old behavior of tapping a Slot), and SHALL be disabled when the belt has only 2 stickers.
5. A move SHALL go through the store's belt actions (a full reset via `setBelt`), so body length stays in sync. Belt order SHALL never change duplicates' relative identity (duplicates are interchangeable).
6. The restart warning from `sticker-belt-ui` (Requirement 4.2) SHALL also guard moves: WHILE a match is `playing` or `paused`, a move first asks for confirmation. After **Restart**, the move is applied and the moved sticker stays selected.

### Requirement 3: Reorder logic

**User Story:** As a developer, I want the move logic pure and tested.

#### Acceptance Criteria

1. A pure helper `moveSticker(types, from, to)` SHALL return a new array with the item moved by swapping adjacent positions, and SHALL return the input unchanged for out-of-range or non-adjacent requests.
2. THE helper SHALL never change belt length or contents (only order).
3. UNIT tests SHALL cover: move left and right, first and last bounds, duplicates, out-of-range indices, and that the input is not mutated.

## Part B: Enemy belt in Custom Sandbox

### Requirement 4: Edit target switch

**User Story:** As a player, I want to build the enemy's program too, so that I can set up my own experiments.

#### Acceptance Criteria

1. WHEN the opponent is `Custom Sandbox`, THE dock SHALL show a two-button switch "Blue Blobs" / "Orange Spikes" that sets the Edit target (default Blue Blobs). Each button SHALL be at least 64 px tall and expose `aria-pressed`.
2. WHEN the opponent is any preset level (L1 to L4), THE switch SHALL NOT be shown and the Edit target SHALL be `PLAYER`.
3. WHEN the opponent changes away from `Custom Sandbox`, THE Edit target SHALL return to `PLAYER`.
4. THE Belt and Toybox SHALL edit the Edit target's belt: slot display, add, remove, move, Critter Size counter, no-hammer hint, next-slot highlight and Slot action bar all follow the Edit target.
5. WHEN the switch is visible, EACH switch button SHALL show its species name and tile count (e.g. "Orange Spikes, 4 Tiles") and carry the Critter Size information, instead of a separate counter; with presets the existing "Critter Size: X Tiles" counter is shown.

### Requirement 5: Store support

**User Story:** As a developer, I want enemy edits to use the same engine-validated path.

#### Acceptance Criteria

1. THE store SHALL expose enemy belt edits that use `setCustomEnemyBelt` (and thus `setBelt`): invalid belts (shorter than 2 or longer than 6) leave state unchanged.
2. WHEN `Custom Sandbox` is the opponent, an enemy belt edit SHALL apply immediately, stop the clock, and return to `idle` (existing `setCustomEnemyBelt` behavior).
3. THE Enemy's custom belt SHALL persist while the player switches between presets and back in the same session (existing `customEnemyBelt` behavior).
4. NEW selectors (enemy belt key, enemy length, enemy has hammer, enemy next slot) SHALL return primitives and be unit tested; the Belt reads through selector factories keyed by species.
5. THE restart warning (guarding adds, removes and moves) SHALL apply to enemy edits as well.

## Part C: Confetti

### Requirement 6: Celebration

**User Story:** As a young player, I want a happy burst when my Blobs win.

#### Acceptance Criteria

1. WHEN a match finishes with `winner === 'PLAYER'`, THE UI SHALL play a confetti burst over the arena once.
2. THE burst SHALL NOT play for an Enemy win or a draw, and SHALL NOT play on Reset or on a belt or opponent change.
3. THE burst SHALL use 60 to 80 small pieces in the project palette (player cyan, enemy coral, peek yellow, lock magenta, go green), launched from the top of the arena, falling with sideways drift and rotation, and finishing within about 2.5 seconds.
4. THE pieces SHALL be lightweight DOM elements in an overlay with `pointer-events: none` (the board and the winner banner stay fully usable). The overlay SHALL be `aria-hidden`.
5. ALL piece motion SHALL be driven imperatively by `animejs` on element refs; no React state SHALL hold per-piece positions, and no state updates SHALL happen per frame.
6. A new match (Reset, opponent change, belt change) SHALL cancel any running burst and remove all pieces immediately; unmounting SHALL do the same (no leaked animations).
7. UNDER `prefers-reduced-motion: reduce`, THE burst SHALL NOT play (the banner alone is shown).
8. THE burst SHALL NOT block or delay the winner banner.

### Requirement 7: Confetti plan is pure and tested

**User Story:** As a developer, I want the particle parameters testable without a browser.

#### Acceptance Criteria

1. A pure function `planConfetti(count, random)` SHALL return an array of piece descriptions (start x as a fraction of the arena width, drift, fall distance, rotation, size, delay, duration, color) with an injectable random source.
2. FOR any random source, EVERY piece SHALL have `delay + duration` of at most 2500 ms, a color from the palette, and values within documented ranges.
3. THE same random sequence SHALL produce the same plan (deterministic).
4. UNIT tests SHALL cover the count, the ranges, the 2.5 s cap, the palette, and determinism.

## Part D: Layout and verification

### Requirement 8: Layout

#### Acceptance Criteria

1. THE dock SHALL still fit without vertical scrolling at iPad portrait and landscape sizes, with every button at least 64×64 px. The Slot action bar and the species switch SHALL use space the dock already reserves (e.g. the action bar replaces the Toybox row while a Slot is selected, as the restart warning does, or sits beside the Critter Size counter). Final placement is decided in the design. (Open question Q1.)
2. THE styling SHALL follow the existing neobrutalist tokens.

### Requirement 9: Verification

#### Acceptance Criteria

1. `npx tsc -b`, `npm test`, `npm run lint` and `npm run build` SHALL pass.
2. A headless browser check (as in `sticker-belt-ui`) SHALL cover: select, move left and right, bounds, remove, selection clearing; the species switch in Custom Sandbox and its absence in presets; enemy edits; restart warning on moves; confetti appears on a Player win and not on an Enemy win, and is removed on Reset; no page errors.
3. A human check covers how the confetti and the reorder interaction feel on a real iPad.

## Open Questions

| # | Question | Proposed default |
|---|---|---|
| Q1 | Where does the Slot action bar go? | Replaces the Toybox row while a Slot is selected (same height, no layout jump, same trick as the restart warning). Tapping the Slot again returns to the Toybox. |
| Q2 | Changing "tap a slot removes it" to "tap selects, then act". OK? | Yes: it costs one extra tap for remove but makes reorder possible without drag. |
| Q3 | Confetti for a draw or an Enemy win? | None. Only a Player win celebrates. |
| Q4 | Species switch design | Two big toggle buttons above the belt, only visible in Custom Sandbox. |
| Q5 | Should the Enemy's custom belt survive a page reload? | No; session only (persistence belongs to the campaign/progression spec). |

