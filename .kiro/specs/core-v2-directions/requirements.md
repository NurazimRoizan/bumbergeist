# Requirements: Core v2 - Directions, Torus Arena & Snake Movement

> **Amended by `peek-from-head`.** Frog Peek and Far Peek no longer walk a persistent probe cursor in reading order. They look 2 or 5 tiles from the head in a straight line (`peekCell`), and `advanceCursor` was removed. Where this document describes the scan, the cursor or its parity switch, read it as history. The miss-repeat and patience rules are unchanged, and the player's own patience is now adjustable. See `.kiro/specs/peek-from-head/`.

## Introduction

Core v1 treats the arena as a ring of 64 addresses drawn as an 8×8 grid. Everything is forward-only: Peeks scan forward, Rocket Hop slides left, Clone Egg lays the baby after the tail. A body is always a contiguous run of addresses, and both critters start lying flat. This spec makes the rules match the grid and gives the player control of direction.

- **A. Geometry.** The arena becomes an 8×8 **torus**: leaving one edge re-enters on the opposite edge of the same row or column.
- **B. Direction modifiers.** `PEEK_HOP`, `PEEK_FAR`, `BOOT_SLIDE` and `CLONE_EGG` carry a direction (↑ → ↓ ←) chosen per belt slot. `PEEK_SPIN`, `BONK_HAMMER` and `SHELL_HIDE` stay direction-free.
- **C. Snake movement.** Bodies are paths of grid-adjacent cells. Rocket Hop moves the head one tile in its direction and the body follows.
- **D. Start facing.** A critter starts facing left (the current layout) or down.
- **E. Store and UI.** Belt slots become `type + direction`; the selected-slot action bar gets four direction buttons, and slots show an arrow badge.
- **F. Presets and balance.** L1 to L4 are migrated and re-verified.

Included: `src/core/` (types, address math, state, rules, presets, tests), the store's belt model and selectors, the belt UI, and the scene bits that assumed "index + 1" (slide, hatch, effect planning).

Out of scope: audio, campaign progression, drag-and-drop, final art, relative headings and a Turn sticker, an adaptive "Master Fox" AI, protected cells.

Constraints from the project rules apply throughout: strict TypeScript with no `any`; `src/core` stays free of React and Three.js imports; no state updates inside `useFrame`; anything animated with `animejs` is moved through refs.

## Background: what the original Darwin rules say

Read from the 1971 letter, saved in the repo at `docs/references/darwin_1971.pdf` (readable summary: `docs/references/darwin-1971-notes.md`). The game was devised in August 1961; the document is dated June 29, 1971, so "1971" is when the rules were written up for the 1972 *Software—Practice and Experience* column, not when the game was made.

- The arena is a section of memory, usually about 10,000 locations. An organism of species N occupies S(N) contiguous locations and has an entry point.
- The umpire offers `probe(loc, myno)`, `kill(loc, myno)` and `claim(loc, myno)`. `loc` is **any address in the arena**, so organisms could probe or kill in any direction. `claim` takes an **origin chosen by the caller** inside the free space the probe reported.
- `probe` returns the species at `loc` (or 0 if empty) and the bounds (`bot`, `top`) of the largest free space around it. `kill` takes out whichever individual is at `loc`, whatever its species. A probe must come before a kill or claim on the same `loc`.
- Probing a **protected** cell of an enemy passes control to the enemy at once. Up to 20 cells per species could be protected.
- Organisms relocated by copying themselves (a "move-and-relocate loop"), so movement and reproduction were the same primitive.
- The text does not say the arena wraps around. (An earlier note in `core-simulation-engine/design.md` §11 called it "circular"; the paper does not support that, and its "kill" description there is also looser than the paper. §11 should be corrected when this spec's design is written.)

So free choice of direction is closer to Darwin than v1's forward-only scanning. The 8×8 grid, the torus, belts and snake bodies remain our own modern adaptation.

## Glossary

- **Direction**: one of `UP`, `RIGHT`, `DOWN`, `LEFT`.
- **Torus step**: moving one tile in a direction, wrapping to the opposite edge of the same row or column.
- **Directional sticker**: `PEEK_HOP`, `PEEK_FAR`, `BOOT_SLIDE`, `CLONE_EGG`.
- **Belt slot**: `{ sticker type, direction }`. The direction is meaningful only for directional stickers.
- **Facing**: the direction a critter's head points at spawn. Not stored afterwards.

## Requirements

### Requirement 1: Torus geometry

**User Story:** As a player, I want the board to wrap at its edges, so that the grid I see matches the rules.

#### Acceptance Criteria

1. THE core SHALL provide pure functions `stepCell(index, direction, distance)` and `oppositeOf(direction)`. `stepCell` SHALL move `distance` tiles along the direction, wrapping within the row (for `LEFT` and `RIGHT`) or within the column (for `UP` and `DOWN`).
2. `stepCell` SHALL accept any integer distance (including 0 and values larger than 8) and always return an index 0..63; moving 8 tiles SHALL return the start index.
3. `wrapAddress` (the old 1D ring) SHALL no longer be used for gameplay rules; if it remains exported it SHALL be marked deprecated and unused by rules.
4. Board indices SHALL stay row-major (`index = row * 8 + col`, 0 top-left) so existing rendering and `cellToWorld` keep working.
5. A helper `areTorusAdjacent(a, b)` SHALL report whether two cells are orthogonal neighbors on the torus.`n6. A second pure function `scanStep(index, direction, distance)` SHALL move a **scan cursor** in "reading order": for `RIGHT` and `LEFT` it moves along the row-major order of all 64 cells and continues on the next or previous row at a row end; for `DOWN` and `UP` it moves along the column-major order and continues on the next or previous column at a column end. Distances wrap modulo 64. `scanStep` is used for clone-window start cells (Requirement 5), so a Clone search sweeps the whole board instead of circling one row or column.`n7. A third pure function `advanceCursor(index, direction, distance)` SHALL move the **probe cursor**. For odd distances it equals `scanStep`. For even distances (`PEEK_HOP` moves 2), whenever a step passes the end of the scan order it SHALL also swap the cursor to the neighbouring cell of the other parity (flip the lowest bit of the wrapped scan position), so that repeated even steps visit **every** cell and not only half of them. For any start cell, direction and even distance 2, 64 consecutive steps visit all 64 cells exactly once. (This fixes a v1 imbalance: with a plain `+2`, `PEEK_HOP` could only ever probe cells of the same parity as its starting cell, so half of the board could never be found by Frog Peek.)

### Requirement 2: Belt slots with directions

**User Story:** As a player, I want to choose which way a sticker acts.

#### Acceptance Criteria

1. THE engine SHALL represent a belt as an ordered list of slots, each `{ sticker, direction }`, replacing the previous `Sticker[]` belt. Length limits stay 2 to 6.
2. THE catalog SHALL mark which stickers are directional. A non-directional slot SHALL store a fixed canonical direction (`UP`) that rules ignore and the UI hides.
3. EVERY directional sticker SHALL have a default direction used when it is added without a choice: `PEEK_HOP` and `PEEK_FAR` default to `RIGHT`, `BOOT_SLIDE` to `LEFT`, `CLONE_EGG` to `RIGHT` (the closest to v1 behavior).
4. `validateBelt` SHALL keep the length rule and SHALL also reject (with a typed error) a directional slot whose direction is not one of the four values.
5. `makeBelt` SHALL accept either plain sticker types (using defaults) or `{ type, direction }` entries, so tests and presets stay concise.
6. Duplicate stickers with different directions SHALL be allowed in one belt.

### Requirement 3: Directional Peeks

**User Story:** As a player, I want to peek the way I choose, so that I can search the board my way.

#### Acceptance Criteria

1. `PEEK_HOP` and `PEEK_FAR` SHALL move the Critter's probe cursor 2 or 5 tiles in the slot's direction using `advanceCursor`, then probe that cell. With direction `RIGHT` this equals the v1 behavior until the cursor first passes the end of the scan order (after that, `PEEK_HOP` switches parity as in Requirement 1.7).
2. The probe cursor SHALL persist between turns exactly as in v1 (it starts at the Critter's head cell) and SHALL be updated to the probed cell.
3. A hit, a miss, shield handling, lock steal, combo cap (6), `lastProbedBy` and the "a miss keeps its belt slot (pc rewinds)" rule SHALL behave exactly as in v1.
4. `PEEK_SPIN` SHALL probe the first enemy among `UP`, `RIGHT`, `DOWN`, `LEFT` of the Critter's head (torus neighbors, in that order), or the `UP` neighbor when there is none.
5. THE `PEEK_PING` effect SHALL include the slot's direction (or `null` for Spin).

### Requirement 4: Rocket Hop moves the snake

**User Story:** As a player, I want my Critter to walk in a direction I pick.

#### Acceptance Criteria

1. `BOOT_SLIDE` SHALL move the head one torus step in the slot's direction and each following segment SHALL move into the cell of the segment ahead of it; the old tail cell becomes empty. Body length SHALL NOT change.
2. IF the head's target cell is occupied (by any Critter, including itself), THE move SHALL be blocked: nothing moves and the effect reports `moved: false`.
3. The turn SHALL end after Rocket Hop whether or not it moved (as in v1).
4. THE `SLIDE` effect SHALL include the direction and the full new `cells` list, plus the cell the tail left.
5. A body whose segments cross a board edge (torus wrap) SHALL remain a valid body.

### Requirement 5: Directional Clone Egg

**User Story:** As a player, I want to choose where my baby appears.

#### Acceptance Criteria

1. `CLONE_EGG` SHALL look for a free window by scanning candidate start cells `scanStep(tail, direction, 1 + k)` for `k = 0..15` (16 candidates), in order.
2. A window is the Critter belt length's worth of cells laid out in a straight line from the start cell, extending in the slot's direction by torus `stepCell` steps (so a window that crosses a board edge wraps within its row or column); it is valid when every cell is empty and no two cells coincide.
3. THE first valid window SHALL be used. The baby's head is the start cell and its body follows the line. The baby starts `SLEEPING`, with `pc` 0, probe cursor at its head, and joins the turn queue behind the parent (as in v1).
4. IF no valid window exists or the species already has the maximum living Critters (6), THE result SHALL be `CLONE_CRAMPED` (as in v1).
5. THE `EGG_HATCH` effect SHALL include the direction used.

### Requirement 6: Start facing and spawn layout

**User Story:** As a player, I want my Critter to start facing down if I choose.

#### Acceptance Criteria

1. A match SHALL be created with a start facing per species: `LEFT` (default, equal to the v1 layout) or `DOWN`.
2. FOR `LEFT`, the layout SHALL equal v1 (Player head 8, Enemy head 49, bodies on ascending cells to the right).
3. FOR `DOWN`, the body SHALL be a vertical line with the head at the bottom end and the body trailing upward. The design SHALL choose spawn cells so that, for every belt length 2 to 6 and for every pair of facings (Player and Enemy each `LEFT` or `DOWN`), the two critters never overlap and no body wraps across an edge at spawn.
4. THE start facing SHALL be part of the match setup, applied by `createInitialState`, `setBelt`, and `resetMatch` (a reset keeps the facings).
5. Presets SHALL use `LEFT` for the Enemy. Only Custom Sandbox allows choosing the Enemy facing.
6. THE default Player facing SHALL be `LEFT`, so the default match is unchanged in layout.

### Requirement 7: Invariants and determinism

**User Story:** As a developer, I want the engine to stay provably consistent.

#### Acceptance Criteria

1. `findInvariantViolations` SHALL replace "body contiguous in address order" with "every consecutive pair of body cells is torus-adjacent and all cells are distinct".
2. ALL other invariants (board versus critters, lengths, queue, locks, pc and cursor ranges) SHALL be kept.
3. `stepSimulation` SHALL stay pure (never mutate its input) and deterministic.
4. A fuzz test SHALL run randomized legal belts (random types and directions, lengths 2 to 6, both start facings) for many Steps and assert the invariants after every Step.

### Requirement 8: Store and belt model

**User Story:** As a developer, I want the UI to read and write belts with directions through the store.

#### Acceptance Criteria

1. THE store's belt actions SHALL take `{ type, direction }` entries instead of plain sticker types: `setPlayerBelt`, `setSpeciesBelt`, `setCustomEnemyBelt`, `addSticker(type, direction?)`, `removeStickerAt`.
2. THE belt key used by selectors SHALL include the direction (e.g. `PEEK_HOP:RIGHT,BONK_HAMMER,CLONE_EGG:DOWN`) and `parseBeltKey` SHALL decode it back, dropping unknown parts.
3. THE store SHALL hold each species' start facing (`playerFacing`, `enemyFacing`) and expose `setFacing(species, facing)`. Changing a facing SHALL reset to `idle` like a belt edit and bump `matchId`.
4. THE pure belt helpers (`moveSticker`, `appendSticker`, `removeAt`, `buildSlots`, `hasHammer`, `canAdd`, `canRemove`, next-slot lookup) SHALL work on entries and keep their tested behavior.
5. THE restart warning SHALL guard direction changes and facing changes while a match is in progress.

### Requirement 9: Belt UI

**User Story:** As a player, I want to set a sticker's direction by tapping.

#### Acceptance Criteria

1. WHEN a slot with a directional sticker is selected, THE action bar SHALL show four direction buttons (↑ → ↓ ←) with the current one `aria-pressed`, next to Move left, Move right and Remove. Each button SHALL be at least 64×64 px with an accessible name ("Face up", etc.).
2. FOR a non-directional sticker, THE direction buttons SHALL be hidden (not just disabled).
3. EVERY slot with a directional sticker SHALL show a small arrow badge for its direction; the badge SHALL be visible on all slots, not only the selected one, and SHALL not rely on color alone.
4. Adding a directional sticker from the Toybox SHALL use its default direction (Requirement 2.3); the player changes it by selecting the slot.
5. A start-facing control SHALL let the player choose `LEFT` or `DOWN` for the edit target (the Player always; the Enemy only in Custom Sandbox), with `aria-pressed` and 64 px targets. Its placement is decided in the design (Open question Q3).
6. THE sticker descriptions (tooltips) SHALL mention that direction is chosen on the belt (updated kid-friendly text, no new rules jargon).
7. THE dock SHALL still fit without vertical scrolling at iPad portrait and landscape sizes.

### Requirement 10: Scene and effects

**User Story:** As a player, I want the animations to match the direction.

#### Acceptance Criteria

1. Bodies that cross a board edge SHALL render as separate segments with no joint across the wrap (the existing rule), and joints SHALL appear only between plain grid-adjacent cells.
2. THE slide animation SHALL tween each moved segment from the cell it came from (using the effect's direction), and a blocked slide SHALL bump toward the blocked tile in the slide direction.
3. THE hatch animation SHALL pop in the baby's cells (unchanged); the Peek ring SHALL appear on the probed cell (unchanged).
4. THE effect plan SHALL remain pure and tested, and every animation SHALL still finish within 80% of the tick.

### Requirement 11: Presets and balance

**User Story:** As a player, I want the four levels to stay fair and fun.

#### Acceptance Criteria

1. L1 to L4 SHALL be re-expressed with explicit directions (the design decides the values) and keep their names and kid-friendly descriptions ("Tiny and tricky!" for L3; no preset described as unbeatable).
2. EACH preset SHALL still produce a non-null winner by the time limit against the default Player belt (`PEEK_HOP`, `BONK_HAMMER`, `CLONE_EGG`, default directions, `LEFT`), with invariants checked after every Step.
3. A balance report SHALL be produced (not a hard test): win/draw/loss and average match length for each preset against the default belt and a few alternative belts, before and after v2. Any preset that becomes trivially won or unwinnable SHALL be listed in the report and tuned.
4. THE default Player belt SHALL stay `PEEK_HOP, BONK_HAMMER, CLONE_EGG`.

### Requirement 12: Verification

#### Acceptance Criteria

1. NEW and updated unit tests SHALL cover: `stepCell` and torus adjacency including wraps on all four edges and large distances; each directional Peek (all four directions) hit and miss; Spin on edges; Slide in all four directions including blocked, wrapped, and its effect cells; Clone in all four directions including wrap and cramped; spawn layouts for all lengths and facing pairs; belt validation with directions; store belt actions and facings; belt key round trip with directions; helper functions on entries.
2. EXISTING tests that assumed the 1D ring (row-end skew, forward-only scan, leftward-only slide) SHALL be updated deliberately, one by one, with each change explained in a comment or in the design.
3. `npx tsc -b`, `npm test`, `npm run lint` and `npm run build` SHALL pass.
4. A headless browser pass (temporary scripts) SHALL cover: choose a direction on a slot, arrow badges, start facing, restart warning on direction and facing changes, the dock fitting iPad sizes, and a match playing through with directional belts without page errors.
5. A human check on a real iPad covers feel (the direction buttons, the arrow badges).

## Open Questions

| # | Question | Default (from the brainstorm) |
|---|---|---|
| Q1 | Edge behavior | Torus (decided). |
| Q2 | Does a Peek's cursor move in the chosen direction, or does it start from the head? | Cursor moves in the chosen direction (decided). On a pure torus a repeated horizontal peek would circle its own row forever and never find an enemy in another row, so the cursor uses reading-order stepping (`scanStep`, Requirement 1.6) while bodies, Spin, Slide and the clone window shape use the true torus (`stepCell`), and the cursor additionally switches parity on a lap for even steps (`advanceCursor`) so Frog Peek covers the whole board. |
| Q3 | Where does the start-facing control go? | In the belt row, next to the species switch and counter; if the dock cannot fit it at 1024×768, move it to the header. |
| Q4 | Can a snake move into the cell its own tail is leaving? | No, any occupied target blocks (simple and predictable; revisit if movement feels too stuck). |
| Q5 | Should the Enemy (in Custom Sandbox) also choose a facing? | Yes (Requirement 6.5). |
| Q6 | Should `PEEK_SPIN` get a direction? | No: it already covers all four. |
| Q7 | Should every directional sticker be added with its default, or should the player pick a direction before adding? | Default on add, change by selecting (Requirement 9.4). |

## Amendment: umpire-placed starts, four facings, sandbox start cell

Decided after the first polish pass; supersedes Requirement 6 and the facing parts of Requirements 8 and 9 where they differ.

1. **The umpire places the Critters.** In Darwin 1961 the umpire placed organisms; players did not choose. Against the L1 to L4 presets both Critters always start in the default layout facing `LEFT`, and no start control is shown.
2. **Four facings in the Custom Sandbox.** `StartFacing` is any `Direction`. The head is the end of the line the Critter faces (LEFT: head at the left end, body trails right; RIGHT: mirror; UP: head at the top; DOWN: head at the bottom). Each species owns an L-shaped default region (Player: row 1 cols 0..5 or column 0 rows 0..5; Enemy: row 6 cols 1..6 or column 7 rows 2..7), so all 16 facing pairs are collision-free for lengths 2 to 6.
3. **Sandbox start cell.** In Custom Sandbox, before the first turn, tapping a tile makes it the head of the edit target (`placeStart`). The body trails opposite to the facing on the torus (it may wrap). A tap that would overlap the other Critter is ignored. `SimulationState.startHead` stores the choice (`null` = default layout) and `reset` keeps it.
4. **Belt edits that cause an overlap** (a longer body running into the other Critter) fall back to the default layout for both Critters instead of refusing the edit.
5. **Not Darwin:** the fixed default cells are our own choice; the paper has the umpire place organisms pseudo-randomly.
## Amendment 2: Bonk range, Chase Hop, give-up Peeks

1. **Bonk range.** `BONK_RANGE = 3`: Bonk hits only when `torusDistance(attacker head, nearest target tile) <= 3` (rows plus columns, each the short way round). Peeks stay global (the 1961 rules let a program read any cell; the limit on killing is our own). An out-of-range Bonk is a whiff: `BONK_FIZZLE` with `reason: 'OUT_OF_RANGE'`, the lock is kept, the turn ends, and the belt moves on.
2. **Chase Hop** (`BOOT_CHASE`, not directional). One snake step toward the locked enemy, or the nearest enemy without a lock; only directions that shorten the walk, free tiles preferred, ties UP, RIGHT, DOWN, LEFT; blocked otherwise (reported as a `SLIDE` with `moved: false`).
3. **Peeks give up.** A missed Peek rewinds the belt only while no enemy is spotted and `missStreak < MAX_PEEK_MISSES (8)`; otherwise the belt moves on and the streak resets.
4. **Fair opening.** Enemy default row is 5 (head 41), so the default heads are exactly 4 rows apart and neither side starts in reach. Supersedes "LEFT equals v1" in Requirement 6.2.
5. **Animation.** A hit throws the hammer from the attacker's head to the nearest target tile, then BONK! and the pop-out play; a whiff throws it short and shows TOO FAR. In the sandbox, tiles within reach of the edit target's head are tinted before the first turn.
## Amendment 3: visible searching cue and adjustable Peek patience

1. **Searching cue.** While a species' next Critter is parked on a Peek because its last Peek missed, that belt slot pulses (no animation under reduced motion) and shows a pill with the miss count, for example `2/8`. The slot's accessible name adds "Searching: 2 of 8 misses so far." The pill is hidden while the slot is selected, and it leaves the direction arrow visible.
2. **Patience.** `SpeciesState.maxPeekMisses` (1 to 16, default 8) replaces the global constant. Only the Custom Sandbox can change it (a `-` / `+` stepper beside the facing switch, for the edit target); presets always use 8 so the balance report stays valid. Changing it restarts the match and goes through the restart warning like any other edit. Reset and belt edits keep it.