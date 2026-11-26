> **Partly superseded by `kid-friendly-ui-revamp`.** Section 9 (UI) describes the direction buttons in `SlotActions`, `StickerDock`, `PatienceStepper` and `FacingSwitch`, which were replaced (one-tap direction pad in a popover, one sandbox panel). The engine sections are unchanged. Kept for history; the new spec and the code are the source of truth.

> **Amended by `peek-from-head`.** Frog Peek and Far Peek no longer walk a persistent probe cursor in reading order. They look 2 or 5 tiles from the head in a straight line (`peekCell`), and `advanceCursor` was removed. Where this document describes the scan, the cursor or its parity switch, read it as history. The miss-repeat and patience rules are unchanged, and the player's own patience is now adjustable. See `.kiro/specs/peek-from-head/`.

# Design: Core v2 - Directions, Torus Arena & Snake Movement

Covers `requirements.md` in this folder. Sections 4 to 11 describe the current engine, including the later amendments to the requirements (umpire-placed starts, four facings, sandbox start cell, Bonk range, Chase Hop, give-up Peeks, adjustable patience, searching cue). Background on the original rules: `docs/references/darwin-1971-notes.md`.

## 1. Approach and migration strategy

The engine stays pure and deterministic. The change is mostly in four places: geometry (`address.ts`), the belt model (`stickers.ts`, `types.ts`), spawn/invariants (`state.ts`) and four rules (`peek`, `clone`, `slide`, Spin inside `peek`). Shell, turn order, victory and the step orchestration are untouched. Later amendments added a Bonk range, a Chase Hop sticker and a give-up rule for missed Peeks (sections 4 to 11).

To keep churn low:
- **`Sticker` keeps its shape and gains two fields.** A belt is still `readonly Sticker[]`, so `belt[i].type`, `belt.length` and every `belt.map((s) => s.type)` in the store and tests keep working.
- **A new `BeltEntry` (`{ type, direction }`)** is the plain-data form used by presets, the store and the UI.
- **`makeBelt` accepts both** plain sticker types and entries, so most engine tests only need changes where behavior actually changes.
- **Capture a baseline first** (task 1): the balance harness runs against v1 before any engine change, so the "before" numbers are real.

## 2. Geometry (`src/core/address.ts`)

```ts
type Direction = 'UP' | 'RIGHT' | 'DOWN' | 'LEFT';           // in types.ts
const DIRECTIONS: readonly Direction[] = ['UP', 'RIGHT', 'DOWN', 'LEFT'];   // Spin order

oppositeOf(d: Direction): Direction
stepCell(index: number, d: Direction, distance = 1): number          // true torus: wraps inside the row or column
scanStep(index: number, d: Direction, distance = 1): number          // reading order raster, used for cursors and clone starts
areTorusAdjacent(a: number, b: number): boolean                      // some direction's stepCell(a, d, 1) === b
advanceCursor(index: number, d: Direction, distance: number): number   // probe cursor: scanStep + parity flip on a lap for even steps
```

`stepCell`: `row`, `col` from the index; LEFT/RIGHT change `col` by `±distance`, UP/DOWN change `row`, each modulo 8, then `row * 8 + col`. Any integer distance is fine (negative, 0, > 8).

`scanStep`: for `RIGHT`/`LEFT`, `(index ± distance)` modulo 64 (row-major order, end of a row continues at the start of the next row). For `DOWN`/`UP`, convert to column-major position `p = col * 8 + row`, add or subtract `distance` modulo 64, convert back (`col = floor(p / 8)`, `row = p % 8`). This is v1's ring behavior for `RIGHT`, so default matches keep v1's scan pattern.

Why two functions: on a pure torus a repeated horizontal Peek would circle one row forever. Bodies, Spin, Slide and the clone window need the true torus (a snake leaving the right edge re-enters the same row). Scan cursors need to sweep everything. The distinction is documented in the file header.

`wrapAddress` stays exported (`@deprecated`; some tests and `findInvariantViolations` range checks still use it); no rule uses it afterwards.

### Fixing Frog Peek's half-board coverage

In v1 `PEEK_HOP` moved the cursor by `+2` on a ring of 64, so it only ever probed cells of the same parity as the Critter's head: half the board could never be found by Frog Peek. `+5` (`PEEK_FAR`) is coprime with 64 and always visited all cells.

`advanceCursor` fixes this without changing 'peeks 2 tiles':

```ts
advanceCursor(index, d, distance):
  if distance is odd: return scanStep(index, d, distance)
  p = scan position of index (row-major for RIGHT/LEFT, column-major for DOWN/UP)
  forward (RIGHT/DOWN):  raw = p + distance;  wrapped = raw >= 64;  q = raw mod 64
  backward (LEFT/UP):    raw = p - distance;  wrapped = raw < 0;    q = raw + 64 when wrapped
  if wrapped: q = q XOR 1           // swap to the neighbour of the other parity
  return the cell at scan position q
```

With `distance` 2 the wrapped position is always 0 or 1 (forward) or 62 or 63 (backward), so flipping the lowest bit swaps within that pair. Starting on an even position the cursor walks the evens, wraps to an odd position, walks the odds, wraps back to an even position, and visits every cell exactly once per 64 hops. A test checks this for every start cell and direction. `distance` is assumed to be 1 to 63 (the engine only uses 2 and 5).

### Distance (the Bonk range)

```ts
torusDistance(a: number, b: number): number               // rows + columns, each the short way round (0..8)
nearestCell(from: number, cells: readonly number[]): number | null   // closest tile; ties go to the lowest index
```
`ringDistance(a, b) = min(|a - b| % 8, 8 - |a - b| % 8)` on each axis. These are pure, symmetric and tested; the Bonk range (3) and Chase Hop use them.
## 3. Belt model

```ts
// types.ts
interface Sticker {              // belt slot AND catalog entry
  readonly id: string; readonly type: StickerType; readonly emoji: string;
  readonly name: string; readonly tooltip: string; readonly offsetStep?: number;
  readonly directional: boolean;      // NEW
  readonly direction: Direction;      // NEW: catalog = default direction, belt slot = chosen direction
}
interface BeltEntry { readonly type: StickerType; readonly direction: Direction }
```

Catalog (`STICKER_CATALOG`) defaults: `PEEK_HOP` RIGHT, `PEEK_FAR` RIGHT, `BOOT_SLIDE` LEFT, `CLONE_EGG` RIGHT, all `directional: true`; `PEEK_SPIN`, `BONK_HAMMER`, `SHELL_HIDE` `directional: false` with the canonical `UP`.

`stickers.ts`:
- `makeBelt(items: readonly (StickerType | BeltEntry)[]): Sticker[]`. A plain type uses the catalog default. For a non-directional type the direction is forced to `UP`.
- `entriesOf(belt: readonly Sticker[]): BeltEntry[]` (belt back to plain data).
- `validateBelt` keeps the length checks and additionally rejects an invalid direction value with a new `EngineError` `{ code: 'BELT_BAD_DIRECTION'; index: number }`. (The type system prevents this for typed callers; the check protects data coming from strings, e.g. a decoded key.)
- `getSticker(type)` returns the catalog entry with its default direction (unchanged signature).

Two slots of one type with different directions are two distinct objects; nothing depends on `sticker.id` being unique within a belt.

Tooltips (kid friendly, mention direction without rules jargon):
- Frog Peek: "Peeks 2 tiles in the way you pick!"
- Far Scope: "Peeks 5 tiles in the way you pick!"
- Rocket Hop: "Walks your Critter 1 tile in the way you pick!"
- Clone Egg: "Hatches a baby on the side you pick!"
Others unchanged.

## 4. State, spawn layouts and invariants (`state.ts`)

```ts
type StartFacing = Direction;                                   // any of the four
SimulationState.startFacing: Record<SpeciesId, StartFacing>;    // kept for reset/setBelt
SimulationState.startHead:   Record<SpeciesId, number | null>;  // custom start cell; null = the umpire's default layout
SpeciesState.maxPeekMisses:  number;                            // Peek patience, 1..16, default 8
createInitialState(playerBelt, enemyBelt, maxRounds = 60,
                   facing = DEFAULT_FACING, heads = DEFAULT_HEADS, patience = DEFAULT_PATIENCE): Result<SimulationState>
```

`createInitialState` returns a typed error for `SPAWN_BAD_HEAD` (a head outside 0..63), `SPAWN_OVERLAP` (the two bodies share a cell) and `BAD_PATIENCE` (not an integer in 1..16). `setBelt` and `resetMatch` pass `startFacing`, `startHead` and the species' `maxPeekMisses` along, so a reset or belt edit keeps all three. `setBelt` has one fallback: if a longer body now overlaps the other Critter's custom start, it rebuilds both Critters in the default layout instead of refusing the edit. `cloneState` copies the records.

### Spawn layouts (`spawnBody(species, facing, length, head?)` returns head-first cells)

**The umpire places the Critters.** In Darwin 1961 the umpire placed organisms; the player did not choose. Against the L1 to L4 presets both Critters always start in the default layout facing `LEFT`. (The fixed default cells are our choice; the paper has the umpire place organisms pseudo-randomly.)

Each species owns an L-shaped region so every facing pair is collision-free: Player row 1 cols 0..5 or column 0 rows 0..5; Enemy row 5 cols 1..6 or column 7 rows 2..7. The head is the end of the line the Critter faces:

| Facing | Head and body (length `L`) |
|---|---|
| LEFT | head at the left end of the row strip, body trails right. Player head 8 (row 1, col 0), Enemy head 41 (row 5, col 1) |
| RIGHT | mirror of LEFT: head at the right end of the same strip, body trails left |
| DOWN | column strip, head at the bottom, body above it (Player column 0 from row 0, Enemy column 7 from row 2) |
| UP | mirror of DOWN: head at the top, body below it |

For lengths 2 to 6 and all sixteen facing pairs no cells overlap and no body crosses a board edge at spawn (checked exhaustively in `state.test.ts`).

**Fair opening.** Rows 1 and 5 are exactly 4 apart on the torus, so in the default layout neither side is within Bonk reach (3) of the other, for every belt length (also tested). With the first v2 layout (Enemy in row 6) the Enemy head was 3 tiles from the Player's second tile while the Player head was 4 from the Enemy, so L3 and L4 could Bonk on turn 1.

**Custom start cell (Custom Sandbox only).** With `heads[species] = h`, the head is `h` and the body is `stepCell(h, oppositeOf(facing), i)` for `i = 0..L-1`, so it may wrap across an edge. The store only allows choosing it before the first turn.

`probeCursor` starts at the head cell. `status` starts `SLEEPING`, `pc` 0, `missStreak` 0.

### Invariant change
In `findInvariantViolations`, replace the contiguous-address check with: for `i > 0`, `areTorusAdjacent(body[i-1], body[i])`, otherwise `"<id>: body not connected at segment <i>"`. The existing "cell claimed by multiple critters" check already catches overlapping cells within and across bodies. Everything else stays.
## 5. Rules

`RuleFn = (state, critter, slot: Sticker) => RuleOutcome`; `step.ts` already reads `belt[critter.pc]` and passes the slot. Rules that ignore it simply don't declare it.

### Peeks (`rules/peek.ts`)
```ts
HOP:  probe(state, critter, advanceCursor(critter.probeCursor, slot.direction, 2))
FAR:  probe(state, critter, advanceCursor(critter.probeCursor, slot.direction, 5))   // odd distance: same as scanStep
SPIN: for d of DIRECTIONS: n = stepCell(head, d, 1); first enemy wins; else stepCell(head, 'UP', 1)
```
A Peek can spot an enemy **anywhere** on the board. The 1961 rules let a program read any cell, so the probe stays global; only the kill is limited (see Bonk).

Hit handling (shield, lock steal, combo cap 6, `lastProbedBy`) is as in v1, and a hit resets `critter.missStreak` to 0. A **miss** is where v2.1 differs from v1:
```ts
critter.missStreak += 1
holdsLock = species.lockedTargetCritterId is a living critter
if (!holdsLock && critter.missStreak < species.maxPeekMisses) rewind pc      // keep searching
else critter.missStreak = 0                                                    // give up: the belt moves on
```
In v1 a miss always rewound the belt, so a Critter searched until it hit. That is our adaptation of the loop Darwin programs wrote themselves (the umpire only offers `probe`, `kill` and `claim`), but with an unlimited search a belt could never reach a Chase Hop after its Peek. So the search ends when an enemy is already spotted or after `maxPeekMisses` misses in a row (default 8; the Custom Sandbox can set 1 to 16 per species; presets always use 8). `PEEK_PING` carries the slot's direction (`null` for Spin).

### Bonk range (`rules/bonk.ts`)
```ts
BONK_RANGE = 3
target = locked critter (alive, enemy) else: BONK_FIZZLE { reason: 'NO_LOCK', targetCell: null }, lock cleared
nearest = nearestCell(head, target.bodyCells)
if (torusDistance(head, nearest) > BONK_RANGE) -> BONK_FIZZLE { reason: 'OUT_OF_RANGE', targetCell: nearest }
                                                   // the lock STAYS, the turn ends, the belt moves on
else kill as before -> HAMMER_SMASH
```
Distance is rows plus columns, each the short way round the torus, from the hammer's head to the nearest tile of the target.

### Walking: Rocket Hop and Chase Hop (`rules/slide.ts`, `rules/chase.ts`)
```ts
walk(state, critter, direction):                     // shared snake step
  target = stepCell(head, direction, 1)
  occupied -> SLIDE { moved: false, cells: [...body], direction, vacated: null }
  else vacate the tail, body = [target, ...body.slice(0, -1)], occupy -> SLIDE { moved: true, cells, direction, vacated }
executeSlide = (s, c, slot) => walk(s, c, slot.direction)          // Rocket Hop
executeChase = (s, c)       => walk(s, c, chooseChaseDirection(s, c))
```
The turn ends whether or not it moved. Any occupied target blocks, including the Critter's own cells (Q4). Body length never changes.

**Chase Hop** (`BOOT_CHASE`, not directional): the goal is the nearest tile of the locked enemy, or of the nearest living enemy when nothing is locked. `chooseChaseDirection` looks at the four neighbours, keeps only those that shorten `torusDistance` to the goal (so it never wanders away), prefers free tiles over occupied ones, and breaks ties in the order UP, RIGHT, DOWN, LEFT. If only blocked tiles help, it picks the best blocked one and the hop bumps; with no goal at all it bumps UP. It reports a normal `SLIDE`, so the animation is shared.

### Clone Egg (`rules/clone.ts`)
```ts
for k in 0..15:
  start = scanStep(tail, slot.direction, 1 + k)
  cells = [0..L-1].map(i => stepCell(start, slot.direction, i))
  if every cell empty && cells are distinct -> use it
```
`findCloneWindow(board, tail, length, direction)`. The population cap (6) and `CLONE_CRAMPED` stay. Baby: head = `cells[0]`, `bodyCells = cells`, `status: 'SLEEPING'`, `pc: 0`, `missStreak: 0`, cursor at its head, queued behind the parent. `EGG_HATCH` gains `direction`. A baby hatched near the enemy is also a way to get into Bonk reach.

### Others
`SHELL_HIDE` is unchanged. The `RuleTable` still maps every `StickerType` (eight now).
## 6. Effects (`types.ts`)

```ts
PEEK_PING    + direction: Direction | null
EGG_HATCH    + direction: Direction
SLIDE        + direction: Direction; + vacated: number | null     // cells = new body, head first (Rocket Hop and Chase Hop)
BONK_FIZZLE  + reason: 'NO_LOCK' | 'OUT_OF_RANGE'; + targetCell: number | null   // the target's tile nearest the hammer
```
`HAMMER_SMASH`, `MATCH_END`, `NONE`, `CLONE_CRAMPED`, `SHELL_UP`, `SLEEP_ZZZ` are unchanged. `Critter` gains `missStreak`.
## 7. Presets (`presets.ts`)

`OpponentPreset.beltTypes: StickerType[]` became `belt: readonly (StickerType | BeltEntry)[]`. Names and kid-friendly descriptions are unchanged ("Tiny and tricky!" for L3). Presets always start in the default layout (both facing `LEFT`) with patience 8.

| Level | Belt | Notes |
|---|---|---|
| 1 Sleepy Blob | Frog Peek, Hidey Shell, Clone Egg | no hammer (tutorial) |
| 2 Bunny Swarm | Frog Peek (right), Frog Peek (up), Clone Egg, Mega Bonk | the second Peek looks up (balance tuning, see the report) |
| 3 Lil' Bonker | Far Scope, Chase Hop, Mega Bonk | v2.1: walks up to what it spots |
| 4 Sneaky Fox | Far Scope, Chase Hop, Mega Bonk, Clone Egg | v2.1: the second Peek became a Chase Hop |

With the Bonk range, an enemy that never moves can only be hit by a Player who walks or hatches into reach, so L3 and L4 got a Chase Hop. All retuning follows `docs/balance-report-v2.md`, not guesses.
## 8. Store and belt model

`src/store/` works on `BeltEntry[]` instead of `StickerType[]`.

- `useGameStore`:
  - `DEFAULT_PLAYER_BELT: readonly BeltEntry[]` (`PEEK_HOP`, `BONK_HAMMER`, `CLONE_EGG` with default directions) and `customEnemyBelt`.
  - `setPlayerBelt`, `setSpeciesBelt`, `setCustomEnemyBelt` take `readonly BeltInput[]`; `addSticker(type, direction?)`; `removeStickerAt(index)`.
  - `buildMatch(playerEntries, opponentId, customEntries, facing, heads, patience)`; `OPPONENT_PRESETS[].belt` goes through `makeBelt`.
  - Setup state: `facing`, `startHead` and `patience` (each per species), plus `editTarget` (which species the belt editor, the start-cell tap and the sandbox controls act on). `applyFreshMatch` copies `startHead` and `patience` from the new simulation, so they can never disagree with the engine (for example after the overlap fallback).
  - Sandbox-only actions, all no-ops outside Custom Sandbox: `setFacing(species, facing)`, `placeStart(cell)` (also only before the first turn; returns false and changes nothing when the body would overlap), `setPatience(species, misses)` (integers 1 to 16). Each applies a fresh match, stops the clock and bumps `matchId`. `setEditTarget('ENEMY')` is ignored outside the sandbox.
  - `selectOpponent`: choosing a preset resets both facings to `LEFT`, both start cells to the default, patience to 8 and the edit target to the Player.
- `beltModel.ts` (all pure): `toBeltKey`/`parseBeltKey` encode `TYPE:DIRECTION` for directional stickers and `TYPE` otherwise; `moveSticker`, `appendSticker`, `removeAt` work on entries; `setDirectionAt(entries, index, direction)` ignores non-directional slots and out-of-range indices; `nextSlotIndex`, `hasHammer`, `canAddSticker`, `canRemoveSticker`, `critterSizeText` keep their behavior.
- `selectors.ts`: belt-key selectors return the new key string; `selectFacingOf(species)`, `selectPatienceOf(species)`, and `selectSearchMissesOf(species)` (the miss streak of the species' next Critter, 0 when it is not searching).
## 9. UI (`src/ui`)

- **Arrow badge:** `Belt` shows a small arrow (`↑ → ↓ ←`) in the bottom-left of every slot whose sticker is directional. It is text, not color. The position number stays top-left; the next-slot ▼ and selection ✓ keep their corners.
- **Searching cue:** the species' next slot gets `slot--searching` while `selectSearchMissesOf > 0`: a pulsing outline (off under `prefers-reduced-motion`) and a small yellow pill `🔎 2/8` in the bottom-right, sized to leave the direction arrow visible. It is hidden while the slot is selected (the ✓ takes that corner), and the slot's accessible name adds "Searching: 2 of 8 misses so far."
- **Direction buttons in `SlotActions`:** when the selected sticker is directional, four buttons (`aria-label="Face up"` and so on; `aria-pressed` for the current one; 64 px) join icon-only Move left, Move right and Remove, in one row at 1024×768.
- **`StickerDock`:** `requestEdit` takes a pending edit: a full replacement belt, a facing, or a patience value. The restart warning covers all of them while a match is in progress. The edit target now lives in the store, so the 3D board can use it.
- **Toybox:** eight stickers now, so each button is 80 px wide to keep one row at 1024 px. Adding uses the sticker's default direction. Chase Hop is non-directional, so it shows no arrow.
- **Sandbox-only controls** (shown only when the opponent is Custom Sandbox, beside the species switch):
  - `PatienceStepper`: `−` / `🔎 N` / `+` for the edit target (64 px buttons, `role="group"`).
  - `FacingSwitch`: one 84 px button showing the facing arrow and the word START; each press cycles UP, RIGHT, DOWN, LEFT. It is a plain button (not `role="switch"`, which suits two states, not four).
  - The belt row wraps in the sandbox, so these sit on their own line.
- **Hint:** in the sandbox, before the first turn, the idle dock caption reads "Tap a tile to set where Blue Blobs start!".
- **Captions:** use the updated tooltips (Mega Bonk mentions the 3-tile reach; Chase Hop: "Hops 1 tile closer to the bad guy you spotted!").
## 10. Scene

- `viewModel.ts`: unchanged. `areGridAdjacent` stays the plain (non-wrapping) test, so a body that crosses a torus edge renders as separate segments.
- `effects.ts` (pure plan): reads the new effect fields. A cue may carry a `delay`, and every cue must end inside 80% of the tick (`delay + duration`). New cue `HAMMER_FLY { from, to, hit, duration }`; new label `TOO_FAR`.
  - `HAMMER_SMASH`: `HAMMER_FLY` from the attacker's head to the nearest smashed tile, then the BONK label and the pop-out start after the flight. The flight takes at most 40% of the capped tick.
  - `BONK_FIZZLE` with `OUT_OF_RANGE`: a short `HAMMER_FLY` (`hit: false`), then a `TOO_FAR` label over the attacker (no wobble). `NO_LOCK` keeps the wobble.
- `effectRunner.ts`: slide moved: segment `i` came from `old = [cells[1], ..., cells[L-1], vacated]`, tweened when the two cells are plain grid-adjacent. Slide blocked: nudge toward `stepCell(head, direction, 1)`. `playHammer` arcs a pooled sprite from the attacker to the target (landing on a hit, falling short at 55% of the way on a miss) and spins it. Labels and pop-outs honor `delay`; the ghost stands in for the target until the hammer lands. All of it mutates three.js objects through animejs refs.
- `EffectPlayer.tsx`: owns the pooled objects (ring, ghosts, six labels including `TOO_FAR`, and the hammer sprite).
- `TileGrid.tsx`:
  - **Tile tap:** tapping a tile calls `placeStart(index)`. The handler reads the store on demand, so the tiles never re-render.
  - **Reach tint:** in the sandbox, before the first turn, tiles within `BONK_RANGE` of the edit target's head are tinted (cyan for the Player, red for the Enemy) by setting material colors through refs from a store subscription, never through React props.
## 11. Balance and verification tooling

- **Harness (`src/core/balance.report.test.ts`):** a Vitest file that runs only when `BALANCE_REPORT=1` is set (otherwise `describe.skip`). It plays every preset against eight Player belts (including Chase Hop belts) to the time limit or a knockout, in the default layout only, because presets are always `LEFT` now, and prints a table. Results go into `docs/balance-report-v2.md`, which keeps the v1 to v2 history and ends with the current "Core v2.1" tables.
- **Fuzz (`src/core/fuzz.test.ts`):** a seeded generator builds legal belts over all eight stickers, all four directions and all four facings, plays up to 300 Steps and calls `assertInvariants` after each; it also checks determinism and that `stepSimulation` never mutates its input.
- **Headless screenshots:** a temporary build that boots into Custom Sandbox, a headless Chrome at 1024×768, and a look at the idle and running screens (dock fit, range tint, searching cue). The temporary hook was removed afterwards.
## 12. Existing tests that change on purpose

| Test area | What changes and why |
|---|---|
| `address.test.ts` | New cases for `stepCell`, `scanStep`, `oppositeOf`, `areTorusAdjacent`; `wrapAddress` cases stay. |
| `stickers.test.ts` | Catalog has `directional`/`direction`; `makeBelt` union input; direction validation. |
| `presets.test.ts` | `beltTypes` becomes `belt`; still checks lengths and descriptions. |
| `state.test.ts` | Spawn layouts for all lengths and facing pairs; the "contiguous addresses" invariant test becomes "connected path". |
| `rules/peek.test.ts` | HOP/FAR via `scanStep` (RIGHT equals v1 values) and the other three directions; Spin order and wrap on the torus (no row-skew); effects carry `direction`. |
| `rules/shell-slide.test.ts` | Slide in four directions, blocked, wrap, effect fields; Shell cases unchanged. |
| `rules/clone.test.ts` | Windows per direction, wrap within the row, cramped; `findCloneWindow` signature has a direction. |
| `step.test.ts`, `simulation.test.ts` | Mostly unchanged (they use `makeBelt(types)`); presets-vs-default still expects a winner by the limit. |
| Store tests | Entries replace plain types; belt-key format; facing actions. |
| `rules/bonk.test.ts` | Kills now need the target within 3 tiles (tests place the Enemy in reach); new range tests: exactly 3 hits, 4 whiffs and keeps the lock, nearest-tile and wrap cases. |
| `rules/peek.test.ts` | New: the give-up after `maxPeekMisses`, no repeat while locked, patience 1 and 3. |
| `rules/chase.test.ts` (new) | Direction choice, free-over-blocked, short way round, no lock, bump. |
| `state.test.ts`, `clone.test.ts`, `viewModel.test.ts` | Enemy default cells moved from row 6 to row 5 (head 41); four facings; custom start cells; patience; fair-opening test. |
| `scene/effects.test.ts` | Effects carry the new fields; hammer flight, delayed smash and TOO FAR cues; every cue (with its delay) ends inside 80% of the tick. |

Each changed expectation gets a comment saying why (Requirement 12.2).

## 13. Fidelity notes to add to `core-simulation-engine/design.md` §11

- The 1971 paper does not state that the arena wraps; v1 and v2 both choose to wrap (v2 as a torus). Mark as our decision.
- `kill(loc)` removes whoever is at `loc`, any species; our Bonk acts on the locked critter. `claim(loc)` takes a caller-chosen origin, which Clone Egg now approximates via direction.
- `probe` returns the free-space bounds; ours returns only hit/miss.
- Reading and killing at a distance is faithful: `probe(loc)` and `kill(loc)` take any address. Our Bonk adds a range limit of 3 (our own rule, so that movement matters); the Peek stays global, as a program could read any cell.
- The umpire placed organisms pseudo-randomly; our default start cells are fixed, and only the Custom Sandbox can change facing and start cell.
- The paper has no search-until-hit rule; the umpire only offers `probe`, `kill` and `claim`. The searching loop came from each program's own code. Our give-up after a number of misses is a game adaptation.

## 14. Decisions and trade-offs

| # | Topic | Decision |
|---|---|---|
| D1 | `Sticker` gains `directional`/`direction` instead of a new belt type | Keeps `belt[i].type` and `belt.length` working everywhere; fewer test rewrites. |
| D2 | Three stepping functions | `stepCell` (torus) for geometry, `scanStep` (reading order) for clone starts, `advanceCursor` (reading order plus a parity flip on a lap) for the probe cursor, so a lone Peek sweeps the whole board and Frog Peek covers all 64 cells. |
| D3 | Default directions equal v1 behavior | Presets and the default belt behave like v1 until the player picks a direction. |
| D4 | Spawn layouts are fixed tables | Deterministic, collision-free, exhaustively testable; no randomness in the engine. |
| D5 | Rule signature gets the slot | The rule needs the chosen direction; `step.ts` already has the slot in hand. |
| D6 | Blocked on any occupied cell | Simple and predictable; revisit if movement feels too stuck. |
| D7 | Balance harness gated by an env var | Keeps `npm test` fast; the before/after report is a deliberate action. |
| D8 | Presets change only when the report says so | Avoids retuning by guesswork. L2's second Peek (v2) and L3/L4's Chase Hop (v2.1) came from balance runs. |
| D9 | Facing control placement | Belt row first; header as the fallback; decided by the 1024×768 headless check. |
| D10 | Who chooses the start | The umpire: presets always use the default layout. Facing and start cell are Custom Sandbox only, like the Enemy belt. |
| D11 | Four facings | Each species owns an L-shaped region (row strip plus column strip), so all 16 facing pairs are collision-free without extra tables. |
| D12 | Bonk range 3, Peek stays global | Reading anywhere is how Darwin worked; limiting only the kill makes moving part of the game. |
| D13 | An out-of-range Bonk whiffs and keeps the lock | The belt can walk closer and try again; no re-search needed. |
| D14 | Chase Hop steps toward the target, never away | Simple to understand and test; steering by hand stays possible with Rocket Hop. |
| D15 | Peek gives up | Without it a belt could never reach its Chase Hop after a Peek that keeps missing. Not searching while an enemy is spotted. |
| D16 | Patience is adjustable in the sandbox only | A tuning knob for experiments; presets keep 8 so the balance report stays valid. |
| D17 | Enemy default row 5 | Rows 1 and 5 are exactly 4 apart on the torus, so neither side starts in Bonk reach. |
| D18 | Overlap fallback | A belt edit that makes a custom start overlap resets both Critters to the default layout instead of refusing the edit. |

