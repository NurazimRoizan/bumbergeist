# Design: Core v2 - Directions, Torus Arena & Snake Movement

Covers `requirements.md` in this folder. Background on the original rules: `docs/references/darwin-1971-notes.md`.

## 1. Approach and migration strategy

The engine stays pure and deterministic. The change is mostly in four places: geometry (`address.ts`), the belt model (`stickers.ts`, `types.ts`), spawn/invariants (`state.ts`) and four rules (`peek`, `clone`, `slide`, Spin inside `peek`). Bonk, Shell, turn order, victory and the step orchestration are untouched.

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
type StartFacing = 'LEFT' | 'DOWN';
SimulationState.startFacing: Record<SpeciesId, StartFacing>;   // NEW, kept for reset/setBelt
createInitialState(playerBelt, enemyBelt, maxRounds = 60, facing = { PLAYER: 'LEFT', ENEMY: 'LEFT' }): Result<SimulationState>
```
`setBelt` and `resetMatch` pass `state.startFacing` along, so they preserve facings. `cloneState` copies the record.

### Spawn layouts (`spawnBody(species, facing, length)` returns head-first cells)

| Species | Facing | Cells (length `L`) |
|---|---|---|
| PLAYER | LEFT | head 8 (row 1, col 0), then 9, 10, ... (row 1, cols 0..L-1) - same as v1 |
| ENEMY | LEFT | head 49 (row 6, col 1), then 50, 51, ... (row 6, cols 1..L) - same as v1 |
| PLAYER | DOWN | column 0, rows 0..L-1; head at the bottom (row L-1), body above it: `8·(L-1), 8·(L-2), ... , 0` |
| ENEMY | DOWN | column 7, rows 2..L+1; head at the bottom (row L+1), body above: `8·(L+1)+7, 8·L+7, ... , 8·2+7` |

Why these cells: for L = 2..6 and all four Player/Enemy facing combinations no cells overlap and no body crosses an edge at spawn (checked exhaustively in a test). Player DOWN (col 0, rows 0..5) never meets Enemy LEFT (row 6, cols 1..6); Enemy DOWN (col 7, rows 2..7) never meets Player LEFT (row 1, cols 0..5).

`probeCursor` starts at the head cell (as in v1). `status` starts `SLEEPING`.

### Invariant change
In `findInvariantViolations`, replace the contiguous-address check with: for `i > 0`, `areTorusAdjacent(body[i-1], body[i])`, otherwise `"<id>: body not connected at segment <i>"`. The existing "cell claimed by multiple critters" check already catches overlapping cells within and across bodies. Everything else stays.

## 5. Rules

### Peeks (`rules/peek.ts`)
```ts
HOP:  probe(state, critter, advanceCursor(critter.probeCursor, slot.direction, 2))
FAR:  probe(state, critter, advanceCursor(critter.probeCursor, slot.direction, 5))   // odd distance: same as scanStep
SPIN: for d of DIRECTIONS: n = stepCell(head, d, 1); first enemy wins; else stepCell(head, 'UP', 1)
```
`RuleFn` is `(state, critter) => RuleOutcome`; the slot is needed for the direction. `step.ts` already reads `belt[critter.pc]` before calling the rule, so it passes the slot as a third argument: `RuleFn = (state, critter, slot: Sticker) => RuleOutcome`. Rules that ignore the slot (Bonk, Shell, Spin) simply don't declare it.

The probe result handling (hit/miss, shield, lock steal, combo cap, pc rewind on miss, `lastProbedBy`) is unchanged. `PEEK_PING` gets `direction: Direction | null` (null for Spin).

### Rocket Hop (`rules/slide.ts`)
```ts
head = body[0]
target = stepCell(head, slot.direction, 1)
if board[target].occupantCritterId !== null  -> blocked: { turnEnds: true, SLIDE { moved: false, cells: [...body], direction, vacated: null } }
vacated = body[last]
vacate(board, [vacated])
body = [target, ...body.slice(0, -1)]
occupy(board, critter)                   // rewrites isHead for all cells
-> { turnEnds: true, SLIDE { moved: true, cells: [...body], direction, vacated } }
```
Any occupied target blocks, including the critter's own cells (requirement Q4). Body length never changes. The old head cell stays occupied (it is now segment 1), so only the tail cell is vacated.

### Clone Egg (`rules/clone.ts`)
```ts
for k in 0..15:
  start = scanStep(tail, slot.direction, 1 + k)
  cells = [0..L-1].map(i => stepCell(start, slot.direction, i))
  if every cell empty && cells are distinct -> use it
```
`findCloneWindow(board, tail, length, direction)`. The population cap (6) and `CLONE_CRAMPED` stay. Baby: head = `cells[0]`, `bodyCells = cells`, `status: 'SLEEPING'`, `pc: 0`, cursor at its head, queued behind the parent. `EGG_HATCH` gains `direction`.

With `RIGHT` the candidate starts equal v1's. The difference from v1 is only the window shape: cells wrap within the row (torus) instead of continuing onto the next row (ring), when a start sits near a row end.

### Others
`BONK_HAMMER` and `SHELL_HIDE` are unchanged. The `RuleTable` still maps every `StickerType`.

## 6. Effects (`types.ts`)

```ts
PEEK_PING   + direction: Direction | null
EGG_HATCH   + direction: Direction
SLIDE       + direction: Direction; + vacated: number | null     // cells = new body, head first
```
`MATCH_END`, `NONE`, `HAMMER_SMASH`, `BONK_FIZZLE`, `CLONE_CRAMPED`, `SHELL_UP`, `SLEEP_ZZZ` unchanged.

## 7. Presets (`presets.ts`)

`OpponentPreset.beltTypes: StickerType[]` becomes `belt: readonly (StickerType | BeltEntry)[]`. All four presets keep their sticker lists with **default directions** (equivalent to v1 for Peeks; Rocket Hop does not appear in any preset). Names and descriptions are unchanged ("Tiny and tricky!" for L3). Any retuning comes from the balance report, not from guesses.

## 8. Store and belt model

`src/store/` works on `BeltEntry[]` instead of `StickerType[]`.

- `useGameStore`:
  - `DEFAULT_PLAYER_BELT: readonly BeltEntry[]` (`PEEK_HOP`, `BONK_HAMMER`, `CLONE_EGG` with default directions).
  - `customEnemyBelt: readonly BeltEntry[]`.
  - `setPlayerBelt`, `setSpeciesBelt`, `setCustomEnemyBelt` take `readonly BeltEntry[]`; `addSticker(type, direction?)`; `removeStickerAt(index)`.
  - `buildMatch(playerEntries, opponentId, customEntries, facing)`; `OPPONENT_PRESETS[].belt` is passed through `makeBelt`.
  - New state `facing: Record<SpeciesId, StartFacing>` and `setFacing(species, facing)` (no-op for `ENEMY` unless `opponentId === 'CUSTOM'`; applies a fresh match, stops the clock, bumps `matchId`).
  - `selectOpponent`: choosing a preset forces the Enemy facing back to `LEFT`.
- `beltModel.ts` (all pure): `toBeltKey`/`parseBeltKey` encode `TYPE:DIRECTION` for directional stickers and `TYPE` otherwise, e.g. `PEEK_HOP:RIGHT,BONK_HAMMER,CLONE_EGG:DOWN`; `parseBeltKey` validates both parts against the catalog and drops anything unknown. `moveSticker`, `appendSticker`, `removeAt` work on entries. New: `setDirectionAt(entries, index, direction)` (ignores non-directional slots and out-of-range indices) and `entriesFromBelt` re-export of `entriesOf`. `hasHammer`, `nextSlotIndex`, `canAddSticker`, `canRemoveSticker`, `critterSizeText` keep their behavior.
- `selectors.ts`: the belt-key selectors return the new key string; others unchanged. Add `selectFacingOf(species)`.

## 9. UI (`src/ui`)

- **Arrow badge:** `Belt` shows a small arrow (`↑ → ↓ ←`) in the bottom-left of every slot whose sticker is directional. It is text, not color, so it works on every background. The existing position number stays top-left; the next-slot ▼ and selection ✓ keep their corners.
- **Direction buttons in `SlotActions`:** when the selected sticker is directional, four buttons (`aria-label="Face up"` and so on; `aria-pressed` for the current one; 64 px) are added. To keep one row at 1024×768, Move left, Move right and Remove become icon-only 64×64 squares when direction buttons are present (the text labels stay in `aria-label`). Total seven 64 px buttons plus gaps is about 490 px, within the left column (about 730 px at 1024).
- **`StickerDock`:** `requestEdit` already takes a full replacement belt, so a direction change is `requestEdit({ nextTypes: setDirectionAt(...), keepSelected: index })`. The pending-edit type is renamed to hold `BeltEntry[]`. The restart warning covers direction changes automatically.
- **Toybox add:** `appendSticker(entries, { type, direction: catalog default })`.
- **`FacingSwitch`** (as built: one 84 px switch button showing the current facing arrow and the word START, `role="switch"`, because a two-button control did not fit the belt row at 1024x768; at that size in Custom Sandbox the row wraps and the switch sits on its own line): originally planned as a compact 2-button segmented control "Starts facing: ◀ / ▼" for the edit target, placed in the belt row (trailing area, beside the species switch in Custom Sandbox). For the Enemy it is shown only in Custom Sandbox. It calls `setFacing`. If the dock overflows at 1024×768, move it into the header; this is verified in the headless pass.
- **Captions:** use the updated tooltips.

## 10. Scene

- `viewModel.ts`: unchanged. `areGridAdjacent` stays the plain (non-wrapping) test, so a body that crosses a torus edge renders as separate segments, as before.
- `effects.ts` (plan): reads the new effect fields; Zzz and labels unchanged.
- `effectRunner.ts`:
  - Slide moved: for new body `cells`, segment `i` came from `old[i]` where `old = [cells[1], ..., cells[L-1], vacated]`; tween each moved group from `cellToWorld(old[i])` to its rest position when the two cells are plain grid-adjacent, else no tween. (Replaces the `wrapAddress(cell + 1)` assumption.)
  - Slide blocked: nudge the head toward `stepCell(head, direction, 1)` when plain-grid-adjacent.
  - Hatch and Peek ring unchanged.

## 11. Balance and verification tooling

- **Harness (`src/core/balance.report.test.ts`):** a Vitest file that runs only when the environment variable `BALANCE_REPORT=1` is set (otherwise `describe.skip`), so it does not slow the normal suite. It plays each preset against a few Player belts to the time limit (or knockout), over a small set of start facings once v2 exists, and prints a table (winner counts and average rounds). It uses only `makeBelt(types)`, `createInitialState`, `stepSimulation`, so the same file runs on v1 and v2 unchanged. Results are copied into `docs/balance-report-v2.md` (before and after).
- **Fuzz (`src/core/fuzz.test.ts`):** a seeded random generator builds legal belts (random types/directions, length 2 to 6, random facings), plays up to 300 Steps and calls `assertInvariants` after each; also checks determinism (same inputs, same result) and that `stepSimulation` never mutates its input (deep-frozen input).
- Alternative belts in the report: default `HOP, BONK, EGG`; `FAR, BONK`; `HOP, FAR, SPIN, BONK, EGG, SHELL`; `SHELL, SLIDE`.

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
| `scene/effects.test.ts` | Effects carry the new fields. |

Each changed expectation gets a comment saying why (Requirement 12.2).

## 13. Fidelity notes to add to `core-simulation-engine/design.md` §11

- The 1971 paper does not state that the arena wraps; v1 and v2 both choose to wrap (v2 as a torus). Mark as our decision.
- `kill(loc)` removes whoever is at `loc`, any species; our Bonk acts on the locked critter. `claim(loc)` takes a caller-chosen origin, which Clone Egg now approximates via direction.
- `probe` returns the free-space bounds; ours returns only hit/miss.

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
| D8 | No change to presets' sticker lists | Avoids retuning by guesswork; changes follow the report. |
| D9 | Facing control placement | Belt row first; header as the fallback; decided by the 1024×768 headless check. |
