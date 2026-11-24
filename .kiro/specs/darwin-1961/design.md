# Design: Darwin 1961

Read `requirements.md` first (same folder). Decisions D117 to D123 are there; the project decision log is in `theme-foundation/requirements.md`. Sources for the rules: `docs/references/darwin-1971-extracted.txt` and `darwin-1971-notes.md`.

## 1. Shape of the solution

```
src/core/darwin/            pure TS, no React, no Three.js, no DOM (Vitest in node)
  types.ts                  Word, Species, GameConfig, GameEvent, Violation, Snapshot
  isa.ts                    the instruction table: op names, operand rules (one source of truth)
  assemble.ts               assemble(text) -> AssembleResult; disassemble(word)
  rng.ts                    mulberry32, seeded, local to core (core imports nothing from ui)
  game.ts                   DarwinGame: the arena, individuals, umpire, step()
  umpire.ts                 probe / kill / claim / transfer / extermination (pure helpers used by game.ts)
  setup.ts                  start-up placement (requirement 3.4), initial control
  snapshot.ts               snapshot(), restore(), runTo(t) using snapshots (replay)
  stats.ts                  cells held per species, population samples, result summary
  presets/                  virus.ts, replicator.ts, hunter.ts (source text) + index.ts
  index.ts                  public exports

src/store/darwinStore.ts    Zustand: setup, programs, playback state, throttled view (no game logic)
src/store/darwinRunner.ts   the run loop: holds the game outside React state, batches instructions per frame
src/ui/darwin/              screen, editor, manual, library, setup, controls, timeline, log, graph, result
  arena/                    layout.ts, strips.ts, draw.ts, glyphs.ts, patterns.ts, effects.ts, ArenaCanvas.tsx
src/audio/darwinCues.ts     maps Darwin events to existing cues, rate limited
```

`src/core/darwin/` is the only place with rules. The store only holds settings and a throttled view; the canvas reads the game directly through a read-only view. Nothing outside `src/core/darwin/` is imported by it.

## 2. The machine

The machine has **no registers**. The only per-individual state is the program counter `pc` and a record of its last probe (section 3.4). Everything else lives in memory cells, which is what the paper's creatures did (Morris's hunter kept its poking increment in its own cells). That makes "start at the entry point when control arrives" (D123) natural, and every individual's state readable by enemies.

### 2.1 Word format

A cell holds one word: `{ op, aMode, a, bMode, b }`. `op` is a small integer, modes are 0..3, `a` and `b` are signed 32-bit integers. An empty cell is `DAT #0, #0` (op `DAT`). In the arena the words live in structure-of-arrays form (`Uint8Array` for op and modes, `Int32Array` for `a` and `b`) so a game of two million instructions stays fast. By convention **numbers live in the `b` field**.

### 2.2 Operand modes

| Syntax | Name | Effective address `ea` | Value `val` |
|---|---|---|---|
| `#n` | immediate | none | `n` |
| `n` | relative (default) | `pc + n` | `cell[ea].b` |
| `@n` | indirect | `t = pc + n`, then `ea = t + cell[t].b` | `cell[ea].b` |
| `=n` | absolute | `n` | `cell[ea].b` |
| `&n` | address-of (D129) | none, it cannot name a cell | `pc + n`, the absolute address of the cell (must be inside the arena) |

The address-of mode is allowed only where a number is read (the `value` role, and in `DAT`); `MOV &n, target` writes `DAT #0, #address` like `MOV #n`. Every `ea` must lie in `0..A-1`, otherwise the individual's species is exterminated (`address-out-of-arena`; no wrapping). Indirect addressing is relative to the pointer's own cell, so a copied pointer to something inside the body still points inside the body of the copy. That is what makes code relocatable for free: **copying a word copies its relative operands**, and only pointers to things outside the body (a scan position, say) need care. This is the 1961 "relocation" problem in our terms, and Vyssotsky's five-instruction move-and-relocate loop becomes the four-instruction copy loop of section 7.

### 2.3 Instructions

Fifteen instructions. "Own cell" means a cell of an individual of the caller's species (a write anywhere else exterminates the species, `write-outside-own-cells`). `A` and `B` are the operands.

| Op | Operands | Effect |
|---|---|---|
| `DAT` | `a, b` | Data. **Executing it** is a wild transfer (`executed-data`). Empty cells are `DAT`. |
| `NOP` | none | Does nothing. |
| `MOV` | `A, B` | If A is immediate: write the word `DAT #0, #A` to `ea(B)`. Otherwise copy the whole word at `ea(A)` to `ea(B)`. `B` cannot be immediate. Write must be own. |
| `ADD` | `A, B` | `cell[ea(B)].b += val(A)`. Own write. |
| `SUB` | `A, B` | `cell[ea(B)].b -= val(A)`. Own write. |
| `JMP` | `A` | `pc = ea(A)`. |
| `JZ` | `A, B` | If `val(B) == 0`, `pc = ea(A)`. |
| `JNZ` | `A, B` | If `val(B) != 0`, `pc = ea(A)`. |
| `DJN` | `A, B` | `cell[ea(B)].b -= 1` (own write), then if the result is not 0, `pc = ea(A)`. |
| `SEQ` | `A, B` | Skip the next instruction if `val(A) == val(B)`. |
| `SNE` | `A, B` | Skip the next instruction if `val(A) != val(B)`. |
| `SLT` | `A, B` | Skip the next instruction if `val(A) < val(B)`. |
| `PROBE` | `A, B` | `loc = ea(A)`. Calls the umpire (3.1). Writes three result cells starting at `ea(B)` (own cells). |
| `KILL` | `A` | `loc = ea(A)`. Calls the umpire (3.2). |
| `CLAIM` | `A` | `origin = ea(A)`. Calls the umpire (3.3). |

`SLT` is an addition to the list in requirement 2.2: free-space sizes have to be compared with `S`, and `JZ`/`JNZ` alone cannot test "less than".

Arithmetic wraps at 32 bits (`| 0`). A jump or skip may land anywhere, but the **next fetch** must be inside the running individual's own block, otherwise the species is exterminated (`pc-outside-block`). Every executed instruction costs 1 unit of game time, including the umpire calls.

### 2.4 Source syntax and the assembler

```
; comment
.name   Hard-shell Virus        ; optional display name (replaces the old ".species <number>", see section 9)
.entry  start                   ; label or offset; default 0
.protect 0-14                   ; offsets, ranges, or labels; at most the protected limit

start:  PROBE @ptr, res         ; label on the same line as an instruction
ptr:    DAT  #0, 40             ; data word: a, b
```

- One instruction or data word per line; **size S = number of such lines**. A label points to the offset of the next word.
- A label can be used as an operand. An operand that is a label becomes a relative offset (`label - thisOffset`) for relative, indirect and jump operands, so labels never break relocation. `=label` is an error (an absolute address of a label is meaningless in a relocatable program).
- Built-in constants (D129): `SIZE` is the number of words (so `MOV #SIZE, count` stays right when the program is edited), and `ARENA` is the arena size given to `assemble` in `options.arenaSize` (default 1,000; the editor passes the size chosen in the setup and assembles again when it changes). Both accept `+n` or `-n`, work in every mode (`=ARENA-1`), and are refused as label names and after `&`.
- Numbers: decimal or `0x` hex, negative allowed, in range -2,147,483,648..2,147,483,647.
- `assemble(text): { ok: true, species } | { ok: false, errors }` where `species = { name, size, entry, protectedOffsets, words, source }`. Errors are `{ line, column, length, message, hint? }`. "Did you mean" uses edit distance 1 or 2 against the instruction table.
- Errors checked in the assembler: unknown instruction or directive, wrong operand count or an immediate operand where an address is needed, a duplicate or missing label, S = 0, S above the cap, entry or protected offset not below S, too many protected offsets, a number out of range, a trailing garbage token.
- `disassemble(word)` prints the canonical form (`MOV @3, 5`); `assemble(disassemble(w))` returns `w` (tested for every op and mode).
- Assembly is fast (a few hundred lines); the editor calls it on every change after a 150 ms pause.

## 3. The umpire

State kept by the umpire (inside `DarwinGame`):

- `owner: Int32Array(A)`: `0` free, else `individualIndex + 1` for each cell of a live individual.
- Individuals as arrays: `species[i]`, `origin[i]`, `alive[i]`, plus `lastProbe[i]` (`{ loc, bot, top } | null`).
- Species table: `size`, `entry`, `protectedMask` (a `Uint8Array(S)` of 0/1), the words used to start individuals, and the limits.
- `control`: the individual currently executing, and `pc`.
- `t`: instructions executed; `sinceCall`: instructions since control arrived or since the last umpire call (the loop limit, D-F).

### 3.1 `PROBE loc`

1. `loc` must be in the arena (else violation).
2. If the cell has an occupant `o` that is **a different individual from the caller** (any species, D-H) and the cell is protected (`protectedMask[loc - origin[o]]`), control passes to `o` (3.5). The instruction does not complete, and nothing is written.
3. Otherwise compute `hisno` (the occupant's species number, or 0) and the free-space limits: for an occupied cell, start from the occupant's block `[origin, origin + S)`; for a free cell, start from `[loc, loc + 1)`; then extend left and right across free cells until a block or the arena edge is reached. The code finds the neighbours by binary search in a sorted list of block origins (`Game.blocks`), not by walking cells: that is what keeps a probe cheap in a 10,000-cell arena (measured 3.8 s to 0.7 s for 2,000,000 instructions). `bot` is the first cell, `top` is the last cell + 1, as in the paper.
4. Write the results into three own cells starting at `ea(B)`: `cell[r].b = hisno`; `cell[r+1].b = bot - (r+1)`; `cell[r+2].b = top - (r+2)`, where `r = ea(B)` and the limits are stored **relative to the cell they sit in**. A result cell can then be used directly as an indirect pointer: `CLAIM @r1` claims at `bot`, and `PROBE @r2` probes at `top`. (The paper's calls returned absolute numbers in registers; relative-to-cell is our version for a position-independent language.)
5. Set `lastProbe[i] = { loc, bot, top }` and reset `sinceCall`.

### 3.2 `KILL loc`

Legal only if `lastProbe` exists and `bot <= loc < top` (deviation D-G, requirement 4.4). Removes the individual at `loc` if there is one (no occupant: nothing happens, no violation), clears its cells in `owner`, **keeps its words** (the corpse, D-J), marks it dead, and logs a `kill` event. If it was the individual in control (a suicide), control passes by D-C (3.5). Resets `sinceCall`.

### 3.3 `CLAIM origin`

Legal only if `lastProbe` exists, `bot <= origin` and `origin + S <= top`, and **every cell** of `[origin, origin + S)` is currently free (a `KILL` after the probe may have freed the occupant's block, which the probe's `bot/top` already included). On success a new individual of the caller's species is registered at `origin` and the cells become owned by it (their current words, usually just written by the caller, are not touched). The caller must **write the body after claiming** (it may only write into own cells). The new individual does not run until control reaches it. `sinceCall` resets.

Because of the order, a typical reproduction is: `PROBE` free space, `CLAIM` into it, then copy the body, then continue. A reader of the arena sees a claimed block of empty words for a short time, which is how the original behaved too.

### 3.4 `lastProbe`

It is cleared when an individual gains control (so a restarted individual cannot kill or claim blindly) and replaced by every probe. It is per individual, not global.

### 3.5 Control passes

- **Protected probe (requirement 4.5):** `control = o`, `pc = entry(o)`, `lastProbe[o] = null`, `sinceCall = 0`, log `control` event `{ from, to, loc }`. The previous individual keeps its memory and its place in the arena, and only runs again if control comes back to it, at its entry point.
- **Death of the individual in control (D-C):** next live individual of the same species with the lowest origin above the dead one (wrapping to the lowest), else the lowest-origin live individual of any species; if none, the game ends. Same reset as above.
- **Extermination:** removes all of a species' individuals, logs `exterminated` with the `Violation`, and passes control by the same rule if it held control.

### 3.6 Violations

`Violation = { kind, individual, species, pc, op, address?, detail }` with `kind` one of: `address-out-of-arena`, `write-outside-own-cells`, `executed-data`, `pc-outside-block`, `kill-without-probe`, `claim-without-probe`, `claim-not-free`, `claim-out-of-probed-space`, `wild-loop`, `bad-operand` (a number where a cell is needed, only possible after self-modification), `bad-result-cells`. Each has a one-line plain-language message in `violationText(v)` used by the log, the result screen and the Manual.

### 3.7 End of the game

`end` is checked after every instruction that can change the world (kill, claim, extermination, control death) and by the time limit. Result: `{ reason: 'last-species' | 'time-out' | 'no-individuals', winner: species | 'draw' | null, ... }`, with the cell counts from `stats.ts`.

## 4. Start-up (`setup.ts`)

1. Per species `count = floor(min(2000, floor(A / (2M))) / S)`. (A species with `S` larger than the share gets 0 and the setup screen refuses to start with a message.)
2. A seeded `mulberry32(seed)` generates origins. For each individual, try up to 50 random origins `0..A-S` that overlap nothing; if all fail, take the first fit from a random start position. Order: species 1's individuals, then species 2's, so the seed alone decides the layout.
3. Words are copied from each species' code. Control starts with the minimal-size species' lowest-origin individual at its entry point.

## 5. Replay and statistics (`snapshot.ts`, `stats.ts`)

- `snapshot(game)` copies the typed arrays, the individual arrays, `control`, `pc`, `t`, `sinceCall`, `lastProbe` and the species' exterminated flags. There is no randomness after start-up, so nothing else is needed. At 1,000 cells a snapshot is about 15 KB; the runner takes one every `max(10_000, limit / 300)` instructions, so a default game keeps about 200 and a 10M-instruction game about 300.
- `runTo(game, t)` restores the nearest earlier snapshot and steps forward. Backward scrubbing costs at most one snapshot interval of instructions (about 10k, under a millisecond to a few milliseconds).
- Events are recorded **once**, in the first pass; scrubbing never re-records. The log holds `kill`, `claim`, `control`, `exterminated` and `end`. `probe` events are not logged by default (a busy game makes hundreds of thousands) but the view effect for a probe is still shown; an "include probes" switch records them, capped at 50,000 events with a note when the oldest are dropped.
- Population: `cellsBySpecies` is sampled every `max(1, limit / 1000)` instructions and on every kill, claim and extermination (the latter coalesced to one point per sample step), giving at most about 1,200 points.

### 5b. The session (`session.ts`)

`createSession(config, placements?)` wraps a game with its snapshots, population log and master event list. `advance(n, { stopOn })` runs forward in chunks that end at every population and snapshot boundary, so the results do not depend on how the caller cuts the run into batches. `seek(t)` restores the nearest earlier snapshot and runs forward; below the highest instruction count reached (`frontier`) the events go to a scratch list, so they are never recorded twice. `Game.onEvent` still sees every event, which is how the view shows effects when replaying.

## 6. The run loop (`darwinRunner.ts`)

- The game lives in a module-level object, **not in React state**. The store holds `status` (`idle | running | paused | finished`), `speed`, `t`, the throttled summary (cells per species, who has control, last events) and settings.
- A `requestAnimationFrame` loop (not an R3F `useFrame`) computes `n = speed * dt` with an accumulator, caps `n` at a per-frame budget (about 8 ms of work, measured with `performance.now()`), calls `game.step(n)` and marks the canvas dirty. "As fast as possible" uses the budget as its cap.
- The store is updated at most 15 times a second (summary and `t`), never from the draw function.
- The canvas draws only when dirty (a step ran, an effect is animating, a resize, a theme change).
- Pause-on-event: `step` takes a `stopOn` set and returns early with the event that matched.
- If the budget measurement shows the main thread suffers at 10,000 instructions per second or "as fast as possible", the engine moves to a Web Worker behind the same `step` interface. This is a task-level decision after measurement, not a requirement, and the engine's API is already message-friendly (snapshots and events are plain data).

## 7. The presets (`presets/`)

The paper gives no code for the three, so these are **our reconstructions** that must behave as the paper says. The assembly text is written and tuned during the tasks against the real engine; this section fixes what each must do and the idioms it uses.

**Idioms**

- **Scan pointer:** a `DAT` cell holding a relative pointer used as `@ptr`; advanced with `ADD`.
- **Loss flag:** a cell set to 1 just before a `PROBE` that may hand control away, and cleared right after the probe returns. On entry, a flag still set means "last time I lost control", so the program adapts. This is the pattern for Morris's hunter.
- **Copy loop (four instructions, size S in a counter cell):**
  ```
  loop: MOV @src, @dst     ; copy one word (its relative operands come with it)
        ADD #1, src
        ADD #1, dst
        DJN loop, cnt
  ```
- **Free-space size:** `top - bot = res2.b - res1.b + 1` (the two limits are stored relative to adjacent cells), computed in a scratch cell with `MOV`/`ADD`/`SUB`, then compared to `S` with `SLT`.

**Hard-shell Virus (15 cells, after McIlroy).** Scans upward through the arena with a pointer. At each position it probes; if an enemy is there, it kills it; then moves the pointer to the next location after the probed space. It has no `CLAIM`, so it cannot reproduce. All 15 cells are protected when the limit allows (at lower limits it protects the first `limit` cells, which include the code that probes). A probe by an enemy on a protected virus cell hands control to the virus, which is how it "fights back".

**Replicator (about 30 cells).** The loop of section 7 plus scan: probe the scan position; if the cell is occupied by another species, `KILL` it (the Replicator fights too, since the paper says the smallest creature did "all three functions"); if the free space is at least `S`, `CLAIM` its start, copy the body with the copy loop, then move on. It protects a few cells (the probe and the pointer), which is cheap.

**Adaptive Hunter (about 44 cells, after Morris).** A scan like the Replicator's, plus the **poke increment** in a cell. After a probe finds the top of a free space (the bottom of an unknown individual), it probes `top + increment`. If that lands on an enemy it kills it and keeps the increment; if control is lost (flag still set at entry) it picks a new increment from a small table. A claimed copy inherits the current increment because the copy loop copies that cell. Its protection pattern is its own choice; tuned so it beats the Replicator in a clear majority of seeds.

**As built (task 2):** the Replicator is 39 words and the Hunter 59 (the paper's 30 and 44 count instructions, ours also count data cells, and ours check both arena edges). Every preset starts with `PROBE 0, me` to learn its species number, and moves its scan pointer before probing, so a restart after losing control always probes somewhere new. With the protected-cell limit at 0, control only ever passes on a death, so the species that starts first wins every game (see `docs/darwin-balance.md`).

All presets are shown in the Library with the one-line story and a note that they are reconstructions. Tests use them as the acceptance check for the engine (requirement 9.2); thresholds are set from measured results, recorded in `docs/darwin-balance.md` (the same practice as `docs/balance-report-v2.md`).

## 8. The arena view (`src/ui/darwin/arena/`)

All pure functions except `draw.ts`, which only draws.

- `layout.ts`: `computeLayout({ cells, width, height, minTile, maxTile = 28 })` (`minTile` is 12 up to 2,000 cells and 4 for the 10,000-cell original size; below 14 px the glyphs become dots and below 8 px the patterns are not drawn, and the Details panel and inspector carry the information; at that size strips are told apart by hue and by the species legend only, which the Manual says) returns `{ cols, rows, tile, gap, rowGutter, width, height, cellRect(i) }`. Columns are chosen so tiles are between 12 and 28 px (about 40 columns at 1,000 px wide for 1,000 cells); the left gutter holds the row address labels (`0`, `40`, `80`, ...), drawn in small text; a thin gap between rows. A test checks every cell index maps to a unique rect inside the canvas.
- `strips.ts`: `buildStrips(view, layout)` turns the live individuals into per-row segments `{ row, fromCol, toCol, species, capLeft, capRight, continuesLeft, continuesRight, hasControl }`. A block that crosses a row break becomes two segments; `continues*` draws a small chevron on both halves so it reads as one block.
- `draw.ts`: `drawArena(ctx, layout, view, theme, effects, nowMs)`. A free cell whose word is not empty (a corpse, D-J) is drawn as a faded tombstone tile with a tiny mark; `view.isCorpse(cell)` supplies it. Draw order: tiles, strips (fill, then pattern), protected-cell marks, entry glyphs, the instruction-pointer highlight, effects, the cursor. Colors come from `COLORS` (read at draw time, as the token file says); player/enemy hues for species 1 and 2, with 3 and 4 reserved by `speciesPalette(slot)`.
- `patterns.ts`: a distinct mark per species slot drawn over the strip: slot 0 dots, slot 1 diagonal stripes, slot 2 checks, slot 3 zigzag. Combined with hue, this meets "not color alone" (WCAG 1.4.1). Contrast of strip vs tile and of marks vs strip is tested against both palettes (3:1 non-text, requirement 7.9).
- `glyphs.ts`: flat `Path2D` heads, one per species and theme (ghost, pumpkin, duck, crab), drawn on each individual's entry cell. Below a 14 px tile they are replaced by a filled dot. They are redrawn simple shapes, not the 3D models, and are the only art in this mode; the owner may replace them later (`docs/assets-required.md` gets a short section).
- `effects.ts`: a queue of `{ kind, cell, from?, startMs, durationMs }` pushed from events. Time-based progress is computed in `draw`; no animation library is needed, and no store is touched. With reduced motion, effects become a static mark held 400 ms. At high speed effects are dropped by a cap of 40 alive, newest first.
- `ArenaCanvas.tsx`: owns the canvas, a `ResizeObserver`, device-pixel-ratio scaling, pointer and keyboard handling (cursor, arrows, Home/End), and the dirty-flag draw loop. The cell inspector is a normal React popover fed by the cursor cell (a selector on the store's `cursor`).
- Accessibility: the canvas has `role="img"` with a short label; the polite live region and Details panel read from `summaryText(view)` (a pure function in `stats.ts`, rate limited to once per 4 seconds of wall time while running, immediately on pause or end).

## 8b. Options added after review (D124 to D128)

- **10,000-cell original size:** all engine arrays are sized by A; the free-space scan stays a linear walk, which is measured in task 1.8 at 10,000 cells too. The default time limit shown in the setup for this size is 10,000,000.
- **Batch run (requirement 13, stretch):** unBatch(config, seeds, { onProgress, signal }) runs games back to back in slices of about 8 ms, yielding to the browser between slices, and returns per-seed results from stats.ts.

## 9. Requirement changes found while designing

Applied to `requirements.md` in the same commit as this design:

1. **2.2:** the instruction list gains `SLT` (needed to compare free-space size with `S`).
2. **2.4:** `.species <number>` becomes `.name <text>`. Species numbers are assigned by the game (1 to M by slot), so a number in the source would only conflict between two programs the player has written.
3. **4.1:** the probe results are stored relative to the cell they are stored in (3.1 above), so they act as pointers.
4. **4.6:** "registers cleared" becomes "the individual's probe record cleared". The machine has no registers.

## 10. UI structure (`src/ui/darwin/`)

- `DarwinScreen.tsx`: two panes. (As built, task 8.1: the game pane comes first in the page, in the wide left column, and the editor with its Manual tab is the narrow right column, so the keyboard order matches the screen at every width. The log and the graph sit under the arena, the result is a sheet.) Originally planned: Left: Editor (tabs: Program, Manual). Right: arena, controls, timeline, and tabs for Log, Graph, Result. Below 1,000 px wide the panes stack; the setup and library use `BottomSheet`.
- `EditorPane.tsx`: textarea with a line-number gutter kept in sync by scroll, error markers in the gutter, a status line, the strip preview, the "Tab inserts a tab" toggle, and the unsaved-changes guard. No editor library in the first version; if highlighting is wanted later, CodeMirror 6 is the option and would be a separate decision (cost: about 150 KB).
- `ManualSheet.tsx`: content in `manual.ts` as data (sections of paragraphs and code samples), so the examples are **assembled by a test** and cannot rot.
- `LibrarySheet.tsx`, `SetupSheet.tsx`, `Controls.tsx`, `Timeline.tsx`, `EventLog.tsx`, `PopulationGraph.tsx` (SVG, with a table alternative), `ResultSheet.tsx`, `Inspector.tsx`, `IntroCard.tsx`.
- Storage keys (all under `chompchomp.`): `darwin.programs` (list of `{ id, name, text, updatedAt }`), `darwin.setup` (last setup), `darwin.seenIntro`. Parsing is defensive and never throws; a version field guards the format. `resetSavedData` clears the prefix.
- Home: a new entry in `HomeScreen`, under Today's puzzle, with the title and tagline; `screenStore` gets `'darwin'` and `goDarwin()`; `AppShell` mounts the screen lazily (`React.lazy`) so the kids' game's first load does not grow; `historySync` treats `darwin` like `adventure` and `daily`.
- Audio: `darwinCues.ts` subscribes to the runner's event stream and maps `kill` to the bonk cue, `claim` to the clone cue and `exterminated` / `end` to the win or lose sting (the exact cue ids are confirmed against `src/audio/cueMap.ts` in the task), with at most 4 cues per second.

## 11. Testing

- `isa`, `assemble`: table-driven, one case per op, mode and error; round trip with `disassemble`.
- `game`: one small hand-built scenario per rule in requirements 3 to 6 (each asserting the exact `Violation`), including: probe of a free cell, probe of an occupied cell, protected probe passing control, a protected probe of a same-species sibling passing control (D-H), probing your own cell keeping control, a killed individual's words staying readable (D-J), kill without probe, claim into a killed space, a copy loop producing a working child, control passing on death, end by last species, by time-out, and a draw.
- `determinism` (20 seeds twice), `replay` (scrub to t equals running to t, for 50 random t), `fuzz` (200 random programs and seeds: no throw, no overlap in `owner`, always ends), `perf` (default game under 2 s in node; the measured number is written into the design).
- `presets`: the three outcome checks of requirement 9.2, plus "each assembles and has no violations against itself".
- `arena/*`: layout (unique rects), strips (a block across a row break), patterns and palette contrast for both themes, `summaryText`.
- UI: editor errors, saved programs storage with corrupt values, keyboard cursor and the live region text, manual samples assemble.

## 12. Risks

| Risk | Handling |
|---|---|
| The presets are hard to write in a new language and may not show the paper's behavior | Tuned in the tasks with the real engine; thresholds come from measurements; if the ISA blocks a behavior the ISA changes before the presets are final (the engine tasks come first, presets after) |
| Games are slow or the page janks at top speed | Time-budgeted batches, dirty-flag drawing, the Web Worker fallback behind the same `step` API; perf test |
| Siblings hand control to each other forever (literal reading of D-H) | Each pass is an umpire call, so the loop limit does not fire; the time limit ends it. The presets are written to avoid it (they skip cells that the last probe shows are their own species), and the balance report records how often it happens |
| Players find assembly too hard | The Manual builds a replicator step by step; the Library has copyable examples; clear plain-language errors; the Replicator template is the default program |
| A game that never ends interestingly (no one can kill anyone) | The time limit always ends it; a time-out winner by territory; the presets are chosen to show decisive games |
| Accessibility of a canvas | Text alternative, keyboard cursor, inspector, patterns not just hue, tested contrast |

## 13. Order of work (feeds `tasks.md`)

1. Engine first and finished before any UI: types, ISA, assembler, game and umpire, setup, snapshots, stats, with all tests including fuzz, determinism and replay.
2. Presets and their balance report (needs the engine).
3. Store, runner and a bare-bones screen (a textarea, a `<pre>` of the arena as text) to play a real game end to end, so the engine can be exercised in the browser before the art work.
4. Arena view (layout, strips, draw, glyphs, patterns, effects, canvas), then controls, timeline, log, graph, result.
5. Editor polish, Manual, Library, setup, storage, intro.
6. Home entry, screen store, shell, reset, audio, assets doc, accessibility pass, final gates.
