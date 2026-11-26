# Implementation Plan: Clear feedback and earned speed

- [x] 1. Earned speed (D)
  - [x] 1.1 `unlockedSpeeds`, `SPEED_UNLOCKS`, `newlyUnlockedSpeed` in `progress.ts` with tests
  - [x] 1.2 Game store `maxSpeed` / `setMaxSpeed`, `cycleSpeed` skips locked speeds; wired from the campaign runtime; tests
  - [x] 1.3 Speed button padlock and unlock text; result screen line; tests
- [x] 2. Outcome cues and sides (A, B, C)
  - [x] 2.1 Core: `blockedByShield` on `PEEK_PING` with a test
  - [x] 2.2 `effects.ts`: new labels, `species` on `RING`, `BEAM` cue with wrap, `tickMs` rule; tests
  - [x] 2.3 Label textures for the five new labels in both themes; ring/beam rendering in `effectRunner.ts` / `EffectPlayer.tsx`
  - [x] 2.4 Audio: enemy peek recipe, mapping of the new labels; tests
- [x] 3. Docs and final check: whole suite, `tsc -b`, `oxlint` (2340 tests pass, 0 warnings)

## Open items

- Nothing was looked at in a browser. Eyeball: beam direction, thickness and the two wrapped strips; dashed enemy ring in both themes; the five new label icons and side bands at real size; light-theme side colours on the tiles; enemy peek sound; "Win level 6" button text at 320 px; the patience control layout.
- A blocked slide now plays the not-allowed sound on every tick it stays blocked; check it is not annoying.
- Dizzy Peek across an edge is drawn as two short stubs.
