# Requirements: Game Store, Board View & Playback Controls

## Introduction

This spec connects the finished pure engine (`src/core`, see `core-simulation-engine`) to a watchable game: a Zustand store that owns the match and the playback clock, an 8×8 board scene, a minimal HUD, and the playback controls (Play/Pause, Step, Speed, Reset). It is the **first visually testable milestone**: pick an opponent, press Play or Step, and watch Blue Blobs and Orange Spikes fight.

Included:
- `src/store/`: match state, playback state machine, interval driver, effect hand-off to the scene, belt-editing actions (no UI yet), derived selectors.
- `src/scene/`: 8×8 board, Critter rendering (segments, eyes, status badges), effect animations (peek ring, bonk, hatch, sleep, shield, slide).
- `src/ui/`: header (opponent select, round counter, territory bar, target-lock indicator), bottom dock containing the playback controls, end-of-match banner, design tokens.

Out of scope (next spec: Sticker Belt & Toybox UI): the sticker palette, belt slot editing UI, the "Critter Size: X Tiles" counter, tap-to-add/remove stickers. The store exposes the belt actions so that spec only needs to call them. Also out of scope: audio, confetti, campaign progression/persistence.

Constraints from the project rules apply throughout: strict TypeScript with no `any`; `src/core` stays framework-agnostic; no React/Zustand state updates inside `useFrame`; meshes animated imperatively with `animejs` must not have their animated transforms bound to reactive props.

## Glossary

- **Tick**: one call to `stepSimulation` made by the playback clock or the Step button.
- **Effect**: the `VisualEffect` returned by a tick, played once by the scene.
- **Playback state**: `idle` (fresh or reset match), `playing`, `paused`, `finished` (winner decided).

## Requirements

### Requirement 1: Match store

**User Story:** As a player, I want one source of truth for the match, so that the board, HUD and controls never disagree.

#### Acceptance Criteria

1. THE store SHALL hold the current `SimulationState`, the playback state, the speed, the selected opponent, and the latest effect.
2. WHEN the store is created, THE match SHALL be a fresh match with the default Player belt (`PEEK_HOP, BONK_HAMMER, CLONE_EGG`) against the Level 1 preset, with playback state `idle`.
3. THE store SHALL replace the template `GameStatus`/`setStatus` API; no template placeholder state SHALL remain.
4. THE store module SHALL import from `src/core` only via its public barrel (`src/core/index.ts`).
5. ALL simulation transitions SHALL go through `stepSimulation`, `createInitialState`, `setBelt` or `resetMatch`; the store SHALL NOT edit simulation state by hand.

### Requirement 2: Playback state machine

**User Story:** As a player, I want clear Play/Pause/Step/Reset behavior, so that I can watch at my own pace.

#### Acceptance Criteria

1. WHEN Play is pressed in `idle` or `paused`, THE store SHALL enter `playing` and start the tick clock.
2. WHEN Pause is pressed (or the Play/Pause button is pressed) in `playing`, THE store SHALL enter `paused` and stop the clock.
3. WHEN Step is pressed in `idle` or `paused`, THE store SHALL perform exactly one tick, then remain `paused` (or `finished` if a winner exists). WHILE `playing`, Step SHALL be ignored.
4. WHEN a tick produces a winner, THE store SHALL enter `finished`, stop the clock, and keep the final state visible. WHILE `finished`, Play and Step SHALL do nothing.
5. WHEN Reset is pressed in any state, THE store SHALL stop the clock, recreate the match from the current belts via `resetMatch`, clear the effect, and enter `idle`.
6. THE store SHALL guarantee at most one active interval at any time, including after rapid Play/Pause/Speed presses.
7. WHEN the store's clock is stopped or the match is reset, no further ticks SHALL occur (no stale-timer ticks).

### Requirement 3: Speed control

**User Story:** As a player, I want 1x/2x/4x speed, so that long matches don't bore me.

#### Acceptance Criteria

1. THE speed SHALL be one of `1`, `2`, `4`, with tick intervals of 600 ms, 300 ms and 120 ms respectively.
2. WHEN the speed button is pressed, THE speed SHALL cycle 1 → 2 → 4 → 1.
3. WHEN the speed changes while `playing`, THE clock SHALL restart at the new interval without skipping or doubling a tick.
4. THE speed SHALL persist across Reset and opponent changes.

### Requirement 4: Opponent selection and belt editing actions

**User Story:** As a player, I want to choose who I fight, so that I can learn from Level 1 up to Level 4.

#### Acceptance Criteria

1. THE store SHALL expose the four presets plus a `CUSTOM` slot for the Enemy belt.
2. WHEN an opponent is selected, THE store SHALL stop the clock, create a fresh match with the new Enemy belt, and enter `idle`.
3. THE store SHALL expose `addSticker(type)`, `removeStickerAt(index)` and `setPlayerBelt(types)` for the Player belt. Each SHALL validate through the engine; invalid results (belt shorter than 2 or longer than 6) SHALL leave state unchanged.
4. WHEN the Player belt changes in any playback state, THE store SHALL apply it through `setBelt` (a full reset), stop the clock, and enter `idle`, so body length never desyncs from belt length.
5. WHEN the belt actions are applied in `idle`, THE board SHALL show the resized Player Critter immediately.

### Requirement 5: Effect hand-off

**User Story:** As a developer, I want the scene to play each effect exactly once, without React re-render storms.

#### Acceptance Criteria

1. WHEN a tick completes, THE store SHALL publish `{ seq, effect, state }` where `seq` increases by 1 per published effect and resets on Reset.
2. THE scene SHALL consume effects through a store subscription outside the React render path (and never inside `useFrame`), playing each `seq` at most once.
3. WHEN Reset or opponent change occurs, THE published effect SHALL be cleared and in-flight animations SHALL be cancelled and visuals restored to the state's cells.
4. THE `NONE` effect SHALL NOT trigger an animation.

### Requirement 6: Board rendering

**User Story:** As a player, I want to see the 8×8 arena and the Critters at a glance, so that I understand what is happening without reading.

#### Acceptance Criteria

1. THE scene SHALL render 64 tiles in an 8×8 grid mapped by `row = floor(i / 8)`, `col = i % 8`, with index 0 at the top-left.
2. Empty tiles SHALL use `#E8ECEF`; Player Critters SHALL use head `#00E5FF` / body `#00B8D4`; Enemy Critters SHALL use head `#FF5252` / body `#FF1744`.
3. WHEN a Critter's consecutive body cells are grid-adjacent, THE view SHALL render a joint between them so it reads as one segmented creature. WHEN consecutive cells are not grid-adjacent (the body wraps across a row end or the ring seam), THE view SHALL render separate segments of the same color with no joint.
4. THE head tile SHALL show eyes (`👀` for Player, angry brow for Enemy) and exactly one status badge by priority: `(!)` target-locked-by-enemy, `🛡️` shielded, `Zzz` sleeping; AWAKE shows none. DEAD Critters SHALL not be drawn.
5. THE `(!)` badge SHALL appear on the one Critter whose id equals the opposing species' `lockedTargetCritterId` (i.e., the Critter that is currently "spotted"), using `#FF0055` with a pulsing scale. A shielded Critter shows `🛡️` instead (badge priority in criterion 4).
6. Tile colors, occupancy and badges MAY be driven by reactive state; animated transforms (position/rotation/scale used by effects) SHALL be driven only by imperative `animejs` calls.
7. THE camera SHALL be fixed (no user orbit) and frame the full board on desktop and iPad in portrait and landscape.

### Requirement 7: Effect animations

**User Story:** As a young player, I want each action to have a clear, bouncy cue.

#### Acceptance Criteria

1. `PEEK_PING` SHALL pulse a `#FFEA00` ring on `cell`; a miss SHALL additionally show `?`.
2. `PEEK_PING` with `stoleLock` SHALL flash the stolen-lock cue on the previously locked Critter.
3. `HAMMER_SMASH` SHALL show a `BONK!` badge and a pop-out of each cell in `cells`.
4. `BONK_FIZZLE` SHALL show a small squeak/wobble on the actor.
5. `EGG_HATCH` SHALL pop the new cells in from scale 0 with a bounce.
6. `CLONE_CRAMPED` SHALL shake the actor's body.
7. `SHELL_UP` SHALL show a shell pop on the actor; `SLIDE` SHALL tween the body to its new cells (a blocked slide shows a small bump).
8. A Peek miss or any turn that ends SHALL show `Zzz` on the actor.
9. EACH animation SHALL complete within 80% of the current tick interval; durations SHALL scale with speed (at 4x, at most 96 ms).
10. WHEN a new effect starts while the previous one is still running (Step spam), THE scene SHALL finish or cancel the previous animation first and settle all transforms to rest.

### Requirement 8: HUD (read-only)

**User Story:** As a player, I want to see who is winning, without reading text.

#### Acceptance Criteria

1. THE header SHALL show the opponent selector, `Round X / 60`, a Blue-vs-Orange territory bar (living tiles per species), and the Target Lock indicator showing which species currently holds a lock (or neither).
2. WHEN `winner` is set, THE UI SHALL show an end-of-match banner using `🏆` for the winner (`Blue Blobs`/`Orange Spikes`) or `🤝` for a draw, plus the finish reason (knockout vs. time).
3. HUD values SHALL be derived through primitive-returning selectors so they re-render only when their values change.

### Requirement 9: Playback controls and layout

**User Story:** As an iPad player, I want big, forgiving buttons and a layout that never scrolls.

#### Acceptance Criteria

1. THE controls SHALL be: a large Play/Pause toggle (▶/⏸), Step (⏭), Speed (⚡ with 1x/2x/4x), Reset (↺).
2. EACH control SHALL have a hit target of at least 64×64 px and SHALL be reachable by touch and keyboard (native `<button>` elements with accessible names).
3. THE Step button SHALL be disabled while `playing` or `finished`; Play SHALL be disabled while `finished`.
4. THE layout SHALL fill `100dvh` with no vertical scrolling: header ≈10%, arena ≈55%, bottom dock ≈35% (the dock holds the controls now and the Sticker Belt later).
5. THE styling SHALL follow the neobrutalist tokens: `3px solid #111111` borders, `4px 4px 0 #111111` hard shadows, pressed state translating `2px, 2px` with a `2px 2px 0 #111111` shadow, canvas background `#FFFDF7`.
6. THE template `HudOverlay`, `SampleTile` and 3D template text SHALL be replaced.

### Requirement 10: Reliability and verification

**User Story:** As a developer, I want the playback logic tested without a browser.

#### Acceptance Criteria

1. THE store SHALL be testable in Vitest without React or a DOM, using fake timers.
2. TESTS SHALL cover: initial state; Play/Pause/Step/Reset transitions including the ignored cases; exactly-one-interval after rapid toggling; speed intervals 600/300/120 ms and mid-play speed change; finishing stops the clock; opponent change and belt change reset to `idle`; invalid belt leaves state unchanged; `seq` monotonicity and reset.
3. THE pure view-model functions (cell render model, joint adjacency, badge priority, territory counts) SHALL be unit-tested.
4. `npm run build`, `npm test` and `npm run lint` SHALL pass.
5. THE playback timer SHALL be cleaned up on unmount of the app (no ticks after unmount) and SHALL auto-pause when the tab becomes hidden.
