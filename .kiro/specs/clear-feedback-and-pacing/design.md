# Design: Clear feedback and earned speed

## D1. Effects pipeline (A, B, C)

`src/scene/effects.ts` (`planEffect`) turns a `VisualEffect` into `Cue`s: pure data. `effectRunner.ts` plays cues with animejs; `labelTextures.ts` draws the floating labels; `src/audio/cueMap.ts` maps effects to sounds.

- `OverlayLabel` gains `SPOTTED | NO_TARGET | BLOCKED | NO_ROOM | SHIELDED`. Each gets a texture next to the existing ones and a theme-aware colour.
- `Cue` `RING` gains `species: SpeciesId`. A new cue `BEAM { from, to, species, wrapped, duration }` draws the line from head to tile; when the path crosses an edge `wrapped` is true and the runner draws two segments (the planner computes the edge cells with `toRowCol` and the direction of the sticker; the effect already carries `direction`).
- `PEEK_PING` (core `types.ts`) gains an optional `blockedByShield?: boolean`, set in `peek.ts` `probe` when the cell holds an enemy tile whose `status` is `SHIELDED`. `planEffect` uses it to pick `SHIELDED` over `MISS`.
- `BONK_FIZZLE` with `reason: 'NO_LOCK'` gets `NO_TARGET`; `SLIDE` with `moved: false` gets `BLOCKED`; `CLONE_CRAMPED` gets `NO_ROOM`.
- Label sprites for peek outcomes take the peeker's side colour as their badge outline; the side colours are the ones the critters already use per theme (see `themed-critters`).
- Audio: `cueMap.ts` maps a peek by the effect's `species`; the enemy's peek uses the same recipe with a lower pitch (a recipe is pure data, so this is a new recipe entry, not code).
- The sleep label is dropped when `tickMs < 300` (`planEffect` already receives `tickMs`).

Tests: `effects.test.ts` covers every new cue, the species on the ring, `wrapped` for every direction and start cell that crosses an edge, and the `tickMs` rule. A core test covers `blockedByShield`.

## D2. Earned speed (D)

- Pure: `unlockedSpeeds(progress, levels)` in `src/campaign/progress.ts` returns the highest allowed `Speed` (1, 2 or 4) from which levels are won (stars at least 1). `SPEED_UNLOCKS = { 2: 'C1-6', 4: 'C2-6' }` is exported.
- The game store gets `maxSpeed: Speed` and `setMaxSpeed(speed)`. `cycleSpeed` skips speeds above `maxSpeed`; `setMaxSpeed` lowers `speed` if needed and restarts the clock when it changes.
- `campaignRuntime.ts` (which already wires the campaign store to the game store) calls `setMaxSpeed(unlockedSpeeds(progress))` on start and whenever progress changes (including reset).
- `Controls.tsx`: when `maxSpeed` is 1 the speed button shows a padlock and the label of the level that unlocks 2x; when it is 2 the label says what unlocks 4x. Level names are looked up from `levelById`.
- Result screen: `newlyUnlocked` already reports stickers; a sibling `newlyUnlockedSpeed(before, after)` reports a speed, and the result copy shows one line.

## D3. Risks

- The speed lock changes tests that set `speed` to 4. Tests that need fast play use `setMaxSpeed(4)` explicitly.
- Players who have only played the sandbox are locked to 1x until they win C1-6; this is the point of the change.
