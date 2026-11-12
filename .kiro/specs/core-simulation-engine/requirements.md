# Requirements: Core Simulation Engine (Chomp & Clone / `darwin-1961-web`)

## Introduction

This spec covers only the **pure, deterministic game logic** for Chomp & Clone: board math, Critter/Species state, the seven Sticker behaviors, turn scheduling, victory resolution, built-in opponents, and match reset/belt editing. It lives entirely in `src/core/` and must have no React, Three.js, Zustand, or timer imports.

Out of scope for this spec (separate specs later): the Zustand store wiring, the `setInterval` playback loop and speed toggle, the 8×8 board rendering (CSS or R3F), neobrutalist styling, audio, confetti, and the Sticker Belt / Toybox UI.

Design decisions confirmed with the owner (see `design.md` §11): a Peek Hit continues the turn (combo) rather than handing control to the enemy as in 1961; there are no protected tiles; "Lil' Bonker" is hard but killable (the in-game description must say "tiny and tricky", not "unbeatable"); the adaptive Morris hunter is deferred to a possible later "Master Fox" level. A "Classic 1961" ruleset is a future option, not part of this spec.

Source of truth: the "CHOMP & CLONE" project specification (sections 3–7, 9, 10). Where that document was ambiguous or self-contradictory, the resolved decision is stated below and listed in `design.md` under "Spec Ambiguities & Decisions".

## Glossary

- **Address**: integer 0–63 identifying a board cell; arithmetic wraps modulo 64.
- **Critter**: one organism occupying `belt.length` contiguous cells. `bodyCells[0]` is the Head.
- **Species**: `PLAYER` or `ENEMY`. All Critters of a species share one Sticker Belt.
- **Step**: execution of exactly one Sticker by the active Critter.
- **Turn**: a Critter's run of one or more Steps, ending when the Critter goes to sleep. A successful Peek continues the same turn.
- **Round**: one pass through the living turn queue; the time limit is counted in rounds (default 60), so large swarms cannot shorten the match.
- **Target Lock**: `SpeciesState.lockedTargetCritterId`, the "loaded gun" for `BONK_HAMMER`.

## Requirements

### Requirement 1: Address and board math

**User Story:** As a developer, I want a single, tested address-math module, so that all rules share the same circular 1D-to-2D arithmetic.

#### Acceptance Criteria

1. THE engine SHALL represent the arena as exactly 64 cells, indexed 0–63, with `row = floor(index / 8)` and `col = index % 8`.
2. THE `wrapAddress(addr)` function SHALL return `((addr % 64) + 64) % 64` for any integer, including negatives and values larger than 64.
3. WHEN a state is created, THE board SHALL contain exactly 64 `BoardCell` entries whose `index`, `row`, and `col` agree with criterion 1.
4. THE core module SHALL NOT import `react`, `three`, `@react-three/*`, `zustand`, or `animejs`.

### Requirement 2: Species, Belts, and Critter footprint

**User Story:** As a player, I want my Critter's body size to equal the number of Stickers I equip, so that the memory-vs-capability trade-off is real.

#### Acceptance Criteria

1. THE engine SHALL reject (return a typed error result, not throw for expected input) any belt with fewer than 2 or more than 6 Stickers.
2. FOR every living Critter, `bodyCells.length` SHALL equal `species[critter.species].belt.length`.
3. FOR every living Critter, `bodyCells` SHALL be `L` contiguous addresses in ascending order modulo 64 (`bodyCells[i] = wrapAddress(head + i)`), with `bodyCells[0]` as the Head.
4. FOR every cell in a living Critter's `bodyCells`, the matching `BoardCell` SHALL have `occupantCritterId` and `occupantSpecies` set, and `isHead` SHALL be true only for `bodyCells[0]`.
5. A `BoardCell` SHALL have an occupant if and only if exactly one living Critter lists that cell in `bodyCells` (no overlaps, no orphan occupants, no dead occupants).
6. THE engine SHALL provide a Sticker catalog defining all seven `StickerType` values with `id`, `emoji`, `name`, and `offsetStep` where applicable (`PEEK_HOP` = 2, `PEEK_FAR` = 5).

### Requirement 3: Match initialization and reset

**User Story:** As a player, I want a fresh, fair board every time I reset or change my belt, so that matches always start in a valid state.

#### Acceptance Criteria

1. WHEN a match is created or reset, THE engine SHALL place one `PLAYER` Critter with Head at index 8 and one `ENEMY` Critter with Head at index 49, each sized to its own belt length.
2. WHEN a match is created or reset, THE engine SHALL set `turnNumber = 0`, `roundNumber = 0`, `maxRounds = 60`, `turnsLeftInRound = 2`, `comboStepsThisTurn = 0`, `winner = null`, both `lockedTargetCritterId = null`, each Critter's `pc = 0`, `probeCursor = bodyCells[0]`, and `status = 'SLEEPING'`.
3. WHEN a match is created or reset, THE `turnQueue` SHALL be `[playerCritterId, enemyCritterId]` and `activeCritterId` SHALL be the Player Critter.
4. FOR every combination of belt lengths 2–6 for both species, initial placement SHALL NOT overlap.
5. WHEN a belt is changed via the engine's `setBelt` operation (equivalently, at any time other than before the first Step), THE engine SHALL return a freshly reset state so that `bodyCells.length` never differs from `belt.length`.
6. WHEN the same inputs (belts) are provided, THE reset result SHALL be identical (deep-equal) on every call.

### Requirement 4: Pure step function and turn scheduling

**User Story:** As a developer, I want a pure `stepSimulation`, so that I can unit-test, replay, and animate the match deterministically.

#### Acceptance Criteria

1. THE engine SHALL export `stepSimulation(state): { nextState, eventEffect }` and SHALL NOT mutate `state` or any nested object of it; `nextState` SHALL be structurally independent of `state`.
2. THE engine SHALL be deterministic: identical input states SHALL produce deep-equal outputs, with no use of `Math.random`, `Date`, or timers.
3. WHEN `state.winner !== null`, THE step function SHALL return the same state content and a `NONE` effect.
4. WHEN the active Critter begins a turn (`comboStepsThisTurn === 0`), THE engine SHALL set its `status = 'AWAKE'` (clearing any `SHIELDED`).
5. EACH Step SHALL execute `species.belt[critter.pc]` and then set `critter.pc = (critter.pc + 1) % belt.length`, EXCEPT that a missed Peek SHALL leave `pc` on the Peek slot so the Critter searches again next turn (Requirement 5.8).
6. WHEN a turn ends, THE engine SHALL set the Critter's `status = 'SLEEPING'` (unless it is `SHIELDED` or `DEAD`), move it from the front to the back of `turnQueue`, reset `comboStepsThisTurn = 0`, increment `turnNumber` by 1, decrement `turnsLeftInRound` (when it reaches 0, increment `roundNumber` and reload `turnsLeftInRound` with the current queue length), and set `activeCritterId` to the new front of `turnQueue`.
7. THE `turnQueue` SHALL contain only living Critter IDs, each exactly once.
8. EACH `eventEffect` SHALL describe the single Step just taken, with enough data (Critter ID, cells, hit/miss) for the UI to animate without re-deriving state.

### Requirement 5: Peek stickers (`PEEK_HOP`, `PEEK_FAR`, `PEEK_SPIN`)

**User Story:** As a player, I want Peeks to find enemies and keep my turn going on success, so that probe-combo play from Darwin is preserved.

#### Acceptance Criteria

1. WHEN `PEEK_HOP` executes, THE engine SHALL set `probeCursor = wrapAddress(probeCursor + 2)`; WHEN `PEEK_FAR` executes, `+5`.
2. WHEN `PEEK_SPIN` executes, THE engine SHALL examine head-relative addresses in the order `head-8` (N), `head+1` (E), `head+8` (S), `head-1` (W), select the first occupied by an enemy Critter, otherwise select North, and set `probeCursor` to the selected address.
3. WHEN a Peek executes, THE engine SHALL set `lastProbedBy` of the probed cell to the active species.
4. WHEN the probed cell is occupied by an enemy Critter whose `status !== 'SHIELDED'` (a **Hit**), THE engine SHALL set `activeSpecies.lockedTargetCritterId` to that Critter's ID AND set `enemySpecies.lockedTargetCritterId = null`, regardless of whether the enemy previously held a lock.
5. WHEN a Hit occurs, THE engine SHALL increment `comboStepsThisTurn`; IF the result is `< 6`, the same Critter SHALL take the next Step in the same turn; IF the result is `>= 6`, the turn SHALL end.
6. WHEN the probed cell is empty, friendly-occupied, or enemy-occupied by a `SHIELDED` Critter (a **Miss**), THE engine SHALL end the turn immediately with a `?`/`SLEEP_ZZZ` miss effect and SHALL NOT change any Target Lock.
7. A Hit on a Critter of the species that currently holds the other lock SHALL clear that lock even if the Hit Critter is not the locked one (revocation applies per species, not per Critter).
8. WHEN a Peek is a Miss, THE Critter's `pc` SHALL remain on that Peek's belt slot (no advance); a Hit advances `pc` normally.

### Requirement 6: `BONK_HAMMER`

**User Story:** As a player, I want the Hammer to destroy the Critter I spotted, so that Peek + Bonk is the core attack loop.

#### Acceptance Criteria

1. WHEN `BONK_HAMMER` executes AND `activeSpecies.lockedTargetCritterId` refers to a living Critter, THE engine SHALL clear every cell in the target's `bodyCells` (occupant fields to `null`, `isHead = false`), set the target's `status = 'DEAD'`, remove it from `turnQueue`, and set `activeSpecies.lockedTargetCritterId = null`.
2. WHEN `BONK_HAMMER` executes AND the lock is `null` OR refers to a Critter that is not alive, THE engine SHALL emit `BONK_FIZZLE`, change no Critter, and set the stale lock to `null`.
3. IN both cases the active Critter's turn SHALL end.
4. WHEN a Critter dies, THE engine SHALL also clear any lock held by the dead Critter's species that refers to a Critter of the dying species (none expected) and SHALL NOT leave a lock referring to a dead Critter.
5. WHEN a kill leaves a species with zero living Critters, THE engine SHALL set `winner` per Requirement 10 in the same Step.

### Requirement 7: `CLONE_EGG`

**User Story:** As a player, I want small Critters to replicate easily, so that a short belt is a strong strategy.

#### Acceptance Criteria

1. WHEN `CLONE_EGG` executes with `L = belt.length`, THE engine SHALL search candidate start addresses `wrapAddress(tail + 1 + k)` for `k = 0..15` in ascending `k` (where `tail = bodyCells[L-1]`) and pick the first for which all `L` cells `start..start+L-1` (mod 64) are empty.
2. IF a window is found, THE engine SHALL create a new Critter of the active species with `bodyCells = [start, …, start+L-1]`, `pc = 0`, `probeCursor = bodyCells[0]`, `status = 'SLEEPING'`, a unique deterministic ID, mark its cells occupied (Head flagged), append its ID to the back of `turnQueue`, and emit `EGG_HATCH` with the new cells.
3. IF no window is found, THE engine SHALL change no board state and emit `CLONE_CRAMPED`.
4. A window SHALL NOT overlap any occupied cell, including the parent's own body.
5. IN both cases the turn SHALL end.
6. THE clone ID generator SHALL be derived from state (e.g., a monotonically increasing counter stored in state), not from randomness or wall-clock time.
7. A species SHALL NOT have more than 6 living Critters; WHEN `CLONE_EGG` executes at the cap, THE engine SHALL emit `CLONE_CRAMPED` and spawn nothing. Dead Critters do not count.

### Requirement 8: `SHELL_HIDE`

**User Story:** As a player, I want a defensive option that breaks the enemy's aim, so that hiding is a real counter.

#### Acceptance Criteria

1. WHEN `SHELL_HIDE` executes, THE engine SHALL set `enemySpecies.lockedTargetCritterId = null` and the active Critter's `status = 'SHIELDED'`, and end the turn.
2. WHILE a Critter is `SHIELDED`, a Peek by the enemy onto any of its cells SHALL be a Miss (Requirement 5.6).
3. WHEN a `SHIELDED` Critter begins its next turn, THE engine SHALL set it to `AWAKE` (shield expires).
4. Turn-end SHALL NOT overwrite `SHIELDED` with `SLEEPING`.

### Requirement 9: `BOOT_SLIDE`

**User Story:** As a player, I want to dodge a lock by moving, so that mobility has value.

#### Acceptance Criteria

1. WHEN `BOOT_SLIDE` executes AND `wrapAddress(head - 1)` is empty, THE engine SHALL shift the body by −1: `bodyCells[i] = wrapAddress(bodyCells[i] - 1)`, vacate the former tail cell, occupy the new head cell, and keep `isHead` on the new `bodyCells[0]`.
2. WHEN `BOOT_SLIDE` executes AND `wrapAddress(head - 1)` is occupied, THE engine SHALL leave the board unchanged and emit a slide-blocked effect.
3. A slide SHALL NOT change `probeCursor`, `pc` handling, or Target Locks.
4. IN both cases the turn SHALL end.

### Requirement 10: Victory resolution

**User Story:** As a player, I want matches to end clearly, so that there is always a winner or draw.

#### Acceptance Criteria

1. WHEN, at the end of a Step, a species has zero living Critters, THE engine SHALL set `winner` to the other species (Total Knockout) and SHALL NOT process further Steps.
2. WHEN, at the end of a Step that ends a turn, `roundNumber >= maxRounds` AND no knockout has occurred, THE engine SHALL count total living `bodyCells` per species and set `winner` to the larger species, or `'DRAW'` if equal.
3. Knockout SHALL take precedence over the turn-limit rule when both apply in the same Step.
4. THE time-limit check SHALL run only when a turn ends, so a combo mid-turn is never cut off.

### Requirement 11: Built-in opponent archetypes

**User Story:** As a player, I want four ready-made opponents, so that I have a campaign from tutorial to challenge.

#### Acceptance Criteria

1. THE engine SHALL export presets exactly matching:
   - L1 "Sleepy Blob": `PEEK_HOP, SHELL_HIDE, CLONE_EGG`
   - L2 "Bunny Swarm": `PEEK_HOP, PEEK_HOP, CLONE_EGG, BONK_HAMMER` (retuned from the 3-sticker original after balance simulation; see `design.md` �12)
   - L3 "Lil' Bonker": `PEEK_FAR, BONK_HAMMER`
   - L4 "Sneaky Fox": `PEEK_FAR, PEEK_HOP, BONK_HAMMER, CLONE_EGG`
2. THE preset for L1 SHALL contain no `BONK_HAMMER`, AND THE L3 preset's description string SHALL NOT claim the Critter is unbeatable or unkillable (suggested: "Tiny and tricky!").
3. EACH preset SHALL pass belt validation (Requirement 2.1).
4. THE engine SHALL accept an arbitrary valid custom belt for the Enemy species (Custom Sandbox).

### Requirement 12: Invariants and verification

**User Story:** As a developer, I want machine-checked invariants, so that rule changes cannot silently corrupt state.

#### Acceptance Criteria

1. THE engine SHALL export `assertInvariants(state)` (or equivalent) that verifies Requirements 2.2–2.5, 4.7, and "no lock refers to a dead or missing Critter".
2. THE test suite (Vitest) SHALL include a unit test per Sticker covering hit/success, miss/failure, and wrap-around cases.
3. THE test suite SHALL include a seeded-free simulation test that runs each preset vs. a default Player belt to completion (winner non-null) with invariants asserted after every Step.
4. THE test suite SHALL include a test that `stepSimulation` does not mutate its input (deep-frozen input).
5. THE test suite SHALL include a test that `comboStepsThisTurn` caps a belt of only Peeks at 6 Hits per turn.
