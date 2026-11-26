# Design: Core Simulation Engine

> **Amended by `peek-from-head`.** Frog Peek and Far Peek no longer walk a persistent probe cursor in reading order. They look 2 or 5 tiles from the head in a straight line (`peekCell`), and `advanceCursor` was removed. Where this document describes the scan, the cursor or its parity switch, read it as history. The miss-repeat and patience rules are unchanged, and the player's own patience is now adjustable. See `.kiro/specs/peek-from-head/`.

Covers `requirements.md` in this folder. All code goes in `src/core/`, framework-agnostic and Vitest-testable per the project structure rules. Strict TypeScript, no `any`.

## 1. Architecture

```
 UI / R3F scene  ──reads──▶  Zustand store (src/store)  ──calls──▶  src/core (pure)
                                  │  owns: SimulationState, effect queue, timer, speed
                                  └─ tick: { nextState, eventEffect } = stepSimulation(state)
```

The core exposes only pure functions over plain, JSON-serializable data. The store (future spec) holds the latest `SimulationState` and pushes each `eventEffect` into a playback queue. The core never knows about timing or speed.

### Module layout

```
src/core/
  types.ts        # all shared types (replaces PuzzleState placeholder)
  address.ts      # BOARD_SIZE, GRID_WIDTH, wrapAddress, toRowCol, rowColToIndex
  stickers.ts     # STICKER_CATALOG, getSticker(type), belt validation
  presets.ts      # OPPONENT_PRESETS (L1–L4)
  state.ts        # createInitialState(belts), setBelt, board helpers, assertInvariants
  step.ts         # stepSimulation (orchestrator)
  rules/
    peek.ts       # executePeek
    bonk.ts       # executeBonk
    clone.ts      # executeClone, findCloneWindow
    shell.ts      # executeShell
    slide.ts      # executeSlide
  turn.ts         # endTurn, wakeCritter
  victory.ts      # checkVictory
  index.ts        # public barrel export
  *.test.ts       # colocated Vitest files
```

## 2. Types

The schema from the project spec is used as-is (`SpeciesId`, `StickerType`, `Sticker`, `Critter`, `SpeciesState`, `BoardCell`, `SimulationState`) with these additions:

```ts
// SimulationState additions
nextCritterSeq: number;   // deterministic clone ID counter

export interface StepResult {
  nextState: SimulationState;
  eventEffect: VisualEffect;
}

export type VisualEffect =
  | { type: 'NONE' }
  | { type: 'PEEK_PING'; critterId: string; species: SpeciesId; cell: number;
      hit: boolean; targetCritterId: string | null;
      stoleLock: boolean;          // enemy lock was revoked (UI shows TARGET_STOLEN)
      comboStep: number }          // comboStepsThisTurn after this step
  | { type: 'HAMMER_SMASH'; critterId: string; targetCritterId: string; cells: number[] }
  | { type: 'BONK_FIZZLE'; critterId: string }
  | { type: 'EGG_HATCH'; critterId: string; babyCritterId: string; cells: number[] }
  | { type: 'CLONE_CRAMPED'; critterId: string }
  | { type: 'SHELL_UP'; critterId: string }
  | { type: 'SLIDE'; critterId: string; moved: boolean; cells: number[] }
  | { type: 'SLEEP_ZZZ'; critterId: string }   // used for Peek misses
  | { type: 'MATCH_END'; winner: SpeciesId | 'DRAW'; reason: 'KNOCKOUT' | 'TIME_LIMIT' };

export type EngineError =
  | { code: 'BELT_TOO_SHORT' | 'BELT_TOO_LONG'; length: number };
export type Result<T> = { ok: true; value: T } | { ok: false; error: EngineError };
```

Effects are single-valued per Step (matching the spec signature). Because a Peek hit that steals the lock and a match-ending Bonk can occur together with another outcome, `PEEK_PING` carries `stoleLock`, and `MATCH_END` supersedes the action effect only when the Step ends the match; to avoid losing the final smash animation, `MATCH_END` is **not** an effect type returned in the same Step — the UI reads `nextState.winner` after playing the action effect. (`MATCH_END` stays in the union for the store/UI to synthesize; the core returns the action effect.) See open question Q6.

Critter IDs: `"P-0"`, `"E-0"` for the initial pair; clones `"P-<seq>"` / `"E-<seq>"` from `nextCritterSeq`.

## 3. Address math (`address.ts`)

```ts
export const BOARD_SIZE = 64;
export const GRID_WIDTH = 8;
export const wrapAddress = (a: number): number => ((a % 64) + 64) % 64;
export const toRowCol = (i: number) => ({ row: Math.floor(i / 8), col: i % 8 });
```

Neighbors for `PEEK_SPIN` use **1D arithmetic** as the spec table gives (`-8, +1, +8, -1`), not true 2D adjacency. This means `+1` from col 7 lands on col 0 of the next row. It stays consistent with the Darwin memory model.

## 4. State shape and board bookkeeping

`board: BoardCell[]` is kept in state (as the spec requires) and treated as a **derived cache of `critters`**. All mutations go through two helpers in `state.ts`:

- `occupy(board, critter)` – writes occupant fields and `isHead`.
- `vacate(board, cells)` – clears occupant fields and `isHead`.

`assertInvariants` rebuilds the expected board from living Critters and deep-compares it, plus checks lengths, contiguity, queue contents, and lock validity.

### Immutability strategy

Each rule receives the state and returns a new state. `step.ts` makes one shallow structural copy up front via a small `cloneState` (new `board` array with copied cells, new `critters` record with copied Critters, new `species` record with copied species, new `turnQueue`). Rules then mutate that private working copy and return it. This is "pure at the boundary" — input is never touched — and cheaper than path-by-path spreads for a 64-cell board. Belts (`Sticker[]`) are shared by reference because they are never mutated by the step function (they are frozen in tests).

## 5. Step algorithm

```
stepSimulation(state):
  if state.winner != null: return { state, NONE }          // copy for independence
  s = cloneState(state)
  critter = s.critters[s.turnQueue[0]]                      // activeCritterId always == queue[0]
  if s.comboStepsThisTurn == 0: critter.status = 'AWAKE'    // wakes; shield expires
  sticker = s.species[critter.species].belt[critter.pc]
  critter.pc = (critter.pc + 1) % belt.length               // advance BEFORE rules; rules never read pc
  { turnEnds, effect } = EXECUTE[sticker.type](s, critter)  // dispatch table
  s.winner = knockoutWinner(s)                              // after every step
  if s.winner == null and turnEnds:
      endTurn(s, critter)                                   // rotate, status, turnNumber++, combo = 0
      if s.winner == null: s.winner = timeLimitWinner(s)    // only on turn boundary
  s.activeCritterId = s.turnQueue[0] ?? null
  return { nextState: s, eventEffect: effect }
```

`EXECUTE` is a `Record<StickerType, (s, c) => { turnEnds: boolean; effect: VisualEffect }>` so adding a Sticker is one table entry plus one file, and TypeScript enforces exhaustiveness.

### Turn semantics

- One call = one Sticker. A 4-Hit combo takes 4 calls and 4 UI ticks, and `comboStepsThisTurn` persists across them in state.
- `turnNumber` (total turns, informational) increments when a **turn ends**; `roundNumber` increments when the queue pass completes. Hits do not increment either.
- Newborn Critters join the queue behind their parent (`endTurn(state, critter, newborns)`).
- If a knockout ends the match mid-turn, `endTurn` is skipped; `turnNumber` is unchanged, and `activeCritterId` remains the actor.
- `endTurn`: pop front, if the Critter is alive push to back; set `status = 'SLEEPING'` unless `SHIELDED`; `comboStepsThisTurn = 0`.

### Peek (`rules/peek.ts`)

```
cursor' = HOP:+2 | FAR:+5 | SPIN: chosen neighbor of head
critter.probeCursor = cursor'
cell = board[cursor']; cell.lastProbedBy = critter.species
isEnemy = cell.occupantSpecies != null && != critter.species
target  = isEnemy ? critters[cell.occupantCritterId] : null
hit     = target != null && target.status != 'SHIELDED'
if !hit: return { turnEnds: true, effect: PEEK_PING(hit=false) }   // UI also plays SLEEP_ZZZ via flag
mine.lockedTargetCritterId = target.id
stole = theirs.lockedTargetCritterId != null
theirs.lockedTargetCritterId = null
combo++
return { turnEnds: combo >= 6, effect: PEEK_PING(hit=true, stoleLock=stole, comboStep=combo) }
```

`stoleLock` is true whenever a lock actually existed; revocation of a `null` lock is a no-op. The miss effect is `SLEEP_ZZZ`; the PEEK_PING ring still needs to show on the missed tile, so the miss returns `PEEK_PING{hit:false}` and the UI plays the Zzz on any `hit:false` ping (Q6).

### Bonk, Clone, Shell, Slide

- **Bonk**: described in Req. 6. Target resolved via `critters[lock]`; a missing/DEAD target is a fizzle that also nulls the lock. Dying Critter: `vacate`, `status = 'DEAD'`, filter from `turnQueue`. Critters are kept in `critters` (not deleted) so the UI can animate their death and for stable IDs.
- **Clone** `findCloneWindow(board, tail, L)`:
  ```ts
  for (let k = 0; k < 16; k++) {
    const start = wrapAddress(tail + 1 + k);
    if (windowIsEmpty(board, start, L)) return start;
  }
  return null;
  ```
  `windowIsEmpty` checks each of `start+i` (wrapped). The search radius is on window **start** offsets (16 candidates), so a window can extend slightly past 16 cells — Q4.
- **Shell**: null the enemy lock; set `SHIELDED`. `endTurn` preserves `SHIELDED`; `wake` clears it.
- **Slide**: `newHead = wrap(head-1)`; if empty, `vacate(tail)`, rotate `bodyCells` to `[newHead, ...old.slice(0,-1)]`, `occupy`. Otherwise blocked.

## 6. Initialization and belt editing (`state.ts`)

```ts
createInitialState(beltPlayer: Sticker[], beltEnemy: Sticker[]): Result<SimulationState>
setBelt(state, species, belt): Result<SimulationState>   // validates, then recreates via createInitialState
```

Spawn: Player head 8, Enemy head 49, `bodyCells[i] = head + i`. Player max span 8–13 (row 1), Enemy 49–54 (row 6): never overlap. Initial `turnQueue = ['P-0','E-0']`. Because `setBelt` always returns a fresh match, "belt edited mid-battle resets the board" is structurally guaranteed; the UI layer cannot desynchronize `bodyCells.length`. The Player starts first.

## 7. Victory (`victory.ts`)

```ts
knockoutWinner(s): SpeciesId | null   // living count per species from critters
timeLimitWinner(s): SpeciesId | 'DRAW' | null  // only if roundNumber >= maxRounds; compares sum of bodyCells.length
```

Counts derive from `critters` with `status !== 'DEAD'`.

## 8. Spec Ambiguities & Decisions

| # | Issue in source spec | Decision |
|---|---|---|
| Q1 | Body direction unclear: example `[10,11,12]` implies ascending, but "Rocket Hop… +1 forward" checks `head - 1`. | Body ascends from head. The Head "faces" lower addresses, so Slide moves the whole body by −1 (matching the `head - 1` emptiness check). Clone spawns behind the tail at `tail + 1`. Probes advance in +direction, so a fresh Critter sweeps over its own body first (those are Misses). |
| Q2 | "Turn" vs. "Step" counting for the 120-turn limit. | **Resolved:** the limit is counted in rounds (`maxRounds = 60`, equal to 120 turns in the opening 1v1). `turnsLeftInRound` is loaded with the queue length at round start and decremented per turn end; babies and kills mid-round shift it by a few turns at most. `turnNumber` remains as a total-turn statistic only. UI shows "Round X / 60". |
| Q3 | `PEEK_SPIN` picks the "first enemy neighbor," even if shielded. | Followed literally: a shielded enemy is still selected, causing a Miss. A smarter pick (skip shielded) is a one-line change. |
| Q4 | Clone search "max radius of 16 cells." | Interpreted as 16 candidate start addresses beginning right after the tail. |
| Q5 | Slide leaves `probeCursor` alone. | Kept; the spec doesn't mention changing it. |
| Q6 | One `eventEffect` per Step, but a hit can imply ping + steal, and a miss implies ping + Zzz. | `PEEK_PING` carries `hit` and `stoleLock` flags; the UI derives Zzz/TARGET_STOLEN animation from them. `MATCH_END` is synthesized by the store from `nextState.winner`. If you prefer `eventEffect: VisualEffect[]`, it's a small change now and costly later — please confirm. |
| Q7 | Peek by a species whose Critter has no enemy alive. | Cannot occur: knockout ends the match. |
| Q8 | `Critter.status` DEAD Critters. | Kept in `critters` for animation; excluded from the queue, board, and counts. |
| Q9 | Whether `SHELL_HIDE` clears only locks on this Critter or on the species. | Species-wide per spec: `enemySpecies.lockedTargetCritterId = null`. |
| Q10 | 8×8 grid in the spec is CSS; the repo is R3F. | Irrelevant to core: only indices are exposed; the scene decides how to draw them. |

## 9. Testing Strategy (Vitest, colocated)

- `address.test.ts`: wrap for negatives, 64, 127, −65; row/col round trip across all 64 indices.
- `state.test.ts`: all 25 belt-length pairs spawn without overlap; invariants hold; deterministic re-creation; belt validation errors.
- One test file per rule: Hit/Miss/shielded/friendly, wrap-around (cursor 62 + 5), Peek combo cap at 6 (all-Peek belt), lock revocation per species, Bonk kill/fizzle/stale lock, Clone success/cramped/wrap, Shell expiry timing, Slide success/blocked/wrap at index 0.
- `step.test.ts`: input is `Object.freeze`d recursively and not mutated; queue rotation; turn counting; winner stickiness; round-limit (`roundNumber >= maxRounds`) territory win/draw, round counting; knockout precedence.
- `presets.test.ts`: exact belts; L1 contains no hammer; every preset validates.
- Property-style loop: for each preset vs. a default Player belt (`PEEK_HOP, BONK_HAMMER, CLONE_EGG`), step up to 5,000 times, `assertInvariants` after each Step, expect termination with non-null `winner` by `maxRounds`.

## 10. Implementation order (for the later tasks doc)

1. `types.ts`, `address.ts`, `stickers.ts`, `presets.ts`
2. `state.ts` (init, helpers, invariants) + tests
3. `turn.ts`, `victory.ts`, `step.ts` skeleton with dispatch table
4. Rules in order: Peek → Bonk → Clone → Shell → Slide
5. Simulation/regression tests; barrel export

## 11. Fidelity Review vs. the 1961 Darwin

Sources: Wikipedia's "Darwin (programming game)" summary, **and the original 1971 letter itself** (saved at `docs/references/darwin_1971.pdf`; readable summary in `docs/references/darwin-1971-notes.md`). The first version of this section rested only on Wikipedia; the corrections below come from reading the letter.

**Matches the original:** linear arena of contiguous memory (the paper does **not** say it wraps around; wrapping is our own decision, a ring in v1 and a torus in v2); probe / kill / claim-and-copy as the three umpire services; footprint trade-off (a short program is harder to hit and copies cheaply); end on time limit or when one side's copies remain; McIlroy's short non-replicating killer; Morris's longer adaptive hunter.

**Discrepancies worth a decision (none block implementation):**

1. **Probe-hit consequence is inverted.** In the original, probing a *protected* location of an enemy made the umpire immediately hand control to the probed program. Control transferred on contact, so the prober lost its turn. In this spec, a hit keeps your turn (combo up to 6) and a miss ends it. The "lock revocation" (steal) is the spec's own replacement for that mechanic. The engine follows the spec, so the "combo" feel is a design invention, not 1961 behavior.
2. **Protected vs. unprotected words.** The original let each program designate up to 20 protected words. Probing an unprotected enemy word lets you locate and kill, while probing a protected word triggers the control hand-off. The spec has no protected cells; every body tile is equally probeable. This is the biggest structural simplification.
3. **"Lil' Bonker is unbeatable" reasoning differs.** In 1961, the 15-instruction program was effectively unkillable because it was shorter than the 20-protected-word limit, so every word was protected. In this spec nothing protects it: a Player with `PEEK_HOP, BONK_HAMMER` can lock and bonk it. It is small and hard to find, not unkillable. Consider softening the in-game description from "unbeatable" if you don't add a protection rule.
4. **Kill target.** In the original, `kill(loc)` removes whichever individual is at `loc`, **regardless of species**, and must follow a `probe` of the same `loc` (the paper's wording; the earlier note about "the last-probed location" was an approximation). `claim(loc)` takes a caller-chosen origin inside the free space that `probe` reported (`probe` returns the free-space bounds, not just hit/miss); ours places the baby at the first free window, and from v2 in a chosen direction. The spec uses a species-level `lockedTargetCritterId` that persists across turns and is revoked when the enemy probes you. This is a reasonable, more teachable translation, but the revocation timing is the spec's invention.
5. **Adaptivity.** Morris's program remembered successful probe offsets and passed them to copies, producing subspecies. "Sneaky Fox" has a fixed belt, so it is flavor only, and all clones share one belt by design. No code change; just don't promise adaptive behavior.
6. **Scale and winner.** The original had no round cap or territory scoring (set time, last survivor wins). Territory-by-tile-count is a modern tie-break, needed for a casual game. Fine.
7. **Mechanics with no 1961 analog:** `SHELL_HIDE`, `BOOT_SLIDE` (Darwin programs relocated themselves by copying with a five-instruction move-and-relocate loop, not sliding), `PEEK_SPIN` and the 2D 8×8 view.

**Owner decisions (confirmed):** keep combo-on-hit (#1); no protected tiles (#2, since lock-steal plus Hidey Shell already fill the defensive role and adding them would reverse #1); Lil' Bonker stays killable with "tiny and tricky" wording (#3); adaptive fox deferred, possibly as a later "Master Fox" with a per-Critter learned offset (#4). Presets carry a `description` field (kid-friendly, no "unbeatable").

**Recommendation:** keep the spec's rules as written (they are internally consistent and kid-friendly) and treat discrepancies 1–2 as deliberate design departures. If you want closer fidelity later, the cheapest toggle is a rule flag on Peek "Hit": `endsTurnOnHit` (1961-style control hand-off) vs. combo continuation. It would be a one-line branch in `rules/peek.ts`, so no architectural change is needed now.

## 12. Balance Pass (post-implementation)

A deterministic simulation (9-11 hand-built Player belts vs. each preset, Player moving first) showed three problems in the original rules, so the engine now includes:

1. **Missed Peek keeps its slot (Req. 5.8).** Previously `[Peek, Bonk]` fizzled its Bonk after every miss, so simple belts lost even to the tutorial. Now a belt reads "keep looking until you spot something, then bonk".
2. **Population cap of 6 living Critters per species (Req. 7.7).** A pure `[Clone, Clone]` belt used to win every level on territory without ever attacking.
3. **Level 2 retuned** to `PEEK_HOP, PEEK_HOP, CLONE_EGG, BONK_HAMMER`. With rules 1-2 the original 3-sticker Bunny Swarm beat 9 of 11 test belts, making it harder than Level 4. The retune beats about 5 of 11 (the Player wins 6/11).

Resulting difficulty by Player win count over the 11 test belts: L1 8, L2 6, L4 5, L3 3. L3 "Lil' Bonker" (a tiny, accurate sniper) is the hardest. If you want monotonic difficulty, swap the order of Levels 3 and 4 (one-line change in `presets.ts`, `level` fields). The sample is small and Player-first; treat it as a direction, not proof.

Known, accepted weak spots: a belt with no `BONK_HAMMER` cannot kill (player error, to be hinted by the belt UI), and `[PEEK_SPIN, BONK_HAMMER]` waits in place until an enemy is adjacent (sentry behavior).
