# Design: Game Store, Board View & Playback Controls

Covers `requirements.md` in this folder. Builds on `src/core` (public API in `src/core/index.ts`).

## 1. Architecture

```
 ui/ (DOM)                       store/                         scene/ (R3F)
 ───────────                     ───────                        ────────────
 Header, Controls, Banner  ──▶   useGameStore (Zustand)   ──▶   BoardScene, TileGrid, CritterLayer
 (selectors, actions)            ├─ sim: SimulationState        └─ EffectPlayer (store.subscribe →
                                 ├─ playback, speed, opponent       animejs on refs)
                                 ├─ published: {seq,effect,state}
                                 └─ clock (setInterval driver)
                                           │
                                           ▼
                                      src/core (pure)
```

Rules respected:
- Core is untouched; the store calls it only through the barrel.
- The scene never receives effects through React props or state. `EffectPlayer` subscribes with `useGameStore.subscribe` inside a `useEffect`, so effects cause **no re-render** and nothing runs in `useFrame`.
- Reactive React props drive only color/occupancy/badges. Positions, scales and rotations touched by `animejs` are set once as constants in JSX and then mutated through refs.

## 2. Files

```
src/store/
  useGameStore.ts      # store definition + actions (replaces template)
  clock.ts             # interval driver (pure TS, injectable timer for tests)
  selectors.ts         # primitive selectors: round, tiles per species, lock holder, etc.
  viewModel.ts         # pure functions: cell render model, joints, badge priority
  useGameStore.test.ts, viewModel.test.ts, clock.test.ts
src/scene/
  GameCanvas.tsx       # Canvas, fixed camera, lights (replaces template)
  BoardScene.tsx       # composes tiles + critters + effects layer
  TileGrid.tsx         # 64 tile meshes (static transforms)
  CritterLayer.tsx     # per-occupied-cell meshes, joints, eyes/badges (via drei <Html> or sprites)
  EffectPlayer.tsx     # subscribe → animejs; no render output
  effects.ts           # effect → animation plan (pure data: which refs, durations)
  boardLayout.ts       # cellToWorld(index) constants
src/ui/
  tokens.ts + styles   # colors, border/shadow tokens (also CSS variables in index.css)
  AppLayout.tsx        # 100dvh grid: header / arena / dock
  Header.tsx           # opponent select, round, territory bar, lock indicator
  Controls.tsx         # ▶/⏸, ⏭, ⚡, ↺
  WinnerBanner.tsx
```

Deleted: `SampleTile.tsx`, `HudOverlay.tsx` (template).

## 3. Store

```ts
type PlaybackState = 'idle' | 'playing' | 'paused' | 'finished';
type Speed = 1 | 2 | 4;
type OpponentId = 'L1' | 'L2' | 'L3' | 'L4' | 'CUSTOM';

interface PublishedEffect { seq: number; effect: VisualEffect; state: SimulationState }

interface GameStore {
  sim: SimulationState;
  playback: PlaybackState;
  speed: Speed;
  opponentId: OpponentId;
  customEnemyBelt: StickerType[];
  published: PublishedEffect | null;   // last tick's effect + resulting state

  play(): void;
  pause(): void;
  togglePlay(): void;
  step(): void;
  cycleSpeed(): void;
  reset(): void;
  selectOpponent(id: OpponentId): void;
  addSticker(t: StickerType): void;
  removeStickerAt(i: number): void;
  setPlayerBelt(types: StickerType[]): void;
  setCustomEnemyBelt(types: StickerType[]): void;  // sandbox Enemy belt; applies at once when CUSTOM is selected
  stopClock(): void;                                // call on unmount
}
```

`tick()` (internal): `const {nextState, eventEffect} = stepSimulation(sim)`; set `sim`, set `published = {seq+1, effect, state}`; if `nextState.winner !== null` → `playback='finished'` and clock stops.

State transitions:

| From \ Action | play | pause | step | reset | belt/opponent change |
|---|---|---|---|---|---|
| idle | → playing | – | tick → paused/finished | idle (fresh) | idle (fresh) |
| playing | – | → paused | ignored | → idle | → idle |
| paused | → playing | – | tick → paused/finished | → idle | → idle |
| finished | – | – | – | → idle | → idle |

Note: Step from `idle` moves to `paused` so the Play button then resumes. Step is not shown as `playing`.

### Clock (`clock.ts`)

```ts
interface Clock { start(ms: number, onTick: () => void): void; stop(): void; isRunning(): boolean }
const createClock = (timer = { setInterval, clearInterval }): Clock
```

The store is built by `createGameStore(clock)` (tests create isolated stores; the app uses the `useGameStore` singleton). `start` always calls `stop` first, which guarantees a single interval. The store owns one clock. Speed changes while playing call `start(newMs)`. The tick callback is a fixed function that reads `get()` each time, so it never uses stale state. The timer is injectable so Vitest can use `vi.useFakeTimers()` with no DOM.

Lifecycle hooks (in `AppLayout` via `useEffect`): on unmount → `stopClock()`; `document.visibilitychange` hidden while `playing` → `pause()`.

### Belt actions

All delegate to core and replace `sim` only on success:

```ts
addSticker(t):   next = [...sim.species.PLAYER.belt types, t]; applyBelt(next)
removeStickerAt: filter index; applyBelt
applyBelt(types): r = setBelt(sim, 'PLAYER', makeBelt(types)); if (!r.ok) return; stop clock; sim = r.value; playback='idle'; published=null
```

`setBelt` already returns a fresh match, which satisfies the "belt edit resets" rule. Validation errors (`BELT_TOO_SHORT`/`TOO_LONG`) are ignored silently here. The belt UI will disable the add/remove buttons at the limits.

### Selectors (`selectors.ts`)

Primitive-returning, so Zustand's default equality (`Object.is`) avoids re-renders: `selectRound`, `selectMaxRounds`, `selectTiles(species)`, `selectLockHolder` (`'PLAYER' | 'ENEMY' | 'NONE'`, see Q4), `selectWinner`, `selectPlayback`, `selectSpeed`.

## 4. View model (`viewModel.ts`, pure and tested)

```ts
interface CellView {
  index: number; row: number; col: number;
  kind: 'EMPTY' | 'HEAD' | 'BODY';
  species: SpeciesId | null;
  critterId: string | null;
  segment: number | null;        // position within the body (0 = head)
  jointNext: number | null;      // board index of the next segment, only if grid-adjacent
  jointPrev: number | null;      // board index of the previous segment, only if grid-adjacent
  badge: 'LOCKED' | 'SHIELDED' | 'SLEEPING' | null;   // head cell only
}buildCellViews(sim): CellView[]   // 64 entries
areGridAdjacent(a, b): boolean    // |row diff| + |col diff| === 1
badgeFor(critter, sim): ...       // priority: LOCKED > SHIELDED > SLEEPING; AWAKE/none → null
```

Joint rule: for segments `i`, `i+1` of the same Critter, `jointNext`/`jointPrev` hold the neighbor's board index when `areGridAdjacent(cells[i], cells[i+1])`, else `null` (so the renderer knows both whether and where to draw a joint). A body that wraps across a row end (e.g. 7 → 8) or the ring seam (63 → 0) has no joint there; the segments are still the same color. This is the honest consequence of the 1D ring, see Q2.

`LOCKED` is true when `sim.species[opponent(c.species)].lockedTargetCritterId === c.id`.

## 5. Scene

**Camera:** perspective, fixed, tilted ~35° from vertical so tiles read as toy blocks, with fov/distance chosen to fit an 8×8 board in the arena aspect (computed from viewport aspect so portrait iPad fits). No OrbitControls (removed from the template).

**Board layout (`boardLayout.ts`):** `cellToWorld(i) = [ (col - 3.5) * S, 0, (row - 3.5) * S ]` with tile pitch `S = 1`. These are used as constants for JSX `position`.

**TileGrid:** 64 `RoundedBox` tiles, static position, `meshStandardMaterial` with a reactive `color` (from `buildCellViews`, so a body shows its species color). Reactive props: color only.

**CritterLayer:** for each occupied cell, a raised segment mesh at the tile's position (refs stored in a `Map<number, Object3D>` keyed by cell). Joints are thin boxes between adjacent segments when `joints.toNext`. Eyes and badges render with drei `<Html center>` (emoji text stays crisp and accessible) attached as children of the head segment. Positions are constants; the **effect player** animates `scale` and `position.y` on these refs only.

**EffectPlayer:**

```ts
useEffect(() => useGameStore.subscribe(
  (s) => s.published,
  (p) => { if (p && p.seq !== lastSeq.current) { lastSeq.current = p.seq; play(p.effect, refs, tickMs) } },
), [])
```

(`subscribeWithSelector` middleware.) `play()` first calls `settleAll()` (cancel running `animejs` timelines and reset scale/y/rotation to rest), then starts the new plan from `effects.ts`. Durations: `min(base, 0.8 * tickMs)`. Because the board colors update reactively from `sim` when the tick commits, effects are designed to be **cosmetic overlays** (rings, badges, pops) that are safe if skipped.

| Effect | Visual |
|---|---|
| `PEEK_PING` | Yellow ring mesh (reused, scaled 0→1.2 & fading) at `cell`; miss adds a floating `?`; `stoleLock` flashes magenta `!` crossing out on the previously locked Critter |
| `HAMMER_SMASH` | `BONK!` Html badge at the first cell; segments in `cells` do a quick scale pop (the tiles already turned empty in state; ghost meshes at those cells run the pop-out) |
| `BONK_FIZZLE` | actor head wobble (rotation z ±0.15) |
| `EGG_HATCH` | new cells' segments scale 0 → 1 with `outBack`; egg emoji pops |
| `CLONE_CRAMPED` | actor body horizontal shake |
| `SHELL_UP` | shell Html emoji pops above head |
| `SLIDE` | segments tween from previous positions (offset −1 tile) to rest; blocked → small bump |
| Miss / turn end | `Zzz` floating text above actor head |

`Zzz` and `?` use DOM nodes inside `<Html>` toggled via refs/classes (`animejs` on the DOM element), so they don't re-render React.

**Reset / opponent change:** `published` becomes `null`; `EffectPlayer` sees it, calls `settleAll()` **and forgets its last seen `seq`** (numbering restarts at 1, so a stale `lastSeq` would wrongly skip the first effects of the next match).

## 6. UI

`AppLayout` is a CSS grid with `height: 100dvh; grid-template-rows: 10% 55% 35%`. Header and dock are DOM; the middle row hosts `<GameCanvas />`. The dock for now contains `Controls` plus a reserved empty region for the future belt UI (a labelled placeholder is not rendered; the region is only structural).

`Controls`: four native `<button>`s, `min-width/height: 64px`, aria-labels ("Play", "Pause", "Step one action", "Change speed, currently 2x", "Reset"), disabled states from the playback table, neobrutalist press styling via CSS (`:active { transform: translate(2px,2px); box-shadow: 2px 2px 0 #111 }`).

`Header`: opponent `<select>` (labels with emoji + level), `Round X / 60`, territory bar (flex widths from tile counts, cyan vs coral), lock indicator (a magenta `!` crosshair chip colored by the holder).

`WinnerBanner`: shown when `playback === 'finished'`; `🏆` + species name or `🤝`; reason from the final state (`roundNumber >= maxRounds` → time, else knockout).

Tokens live in `src/ui/tokens.ts` (typed constants for the scene) and mirrored as CSS variables in `index.css` (body background `#FFFDF7`, replacing the dark template).

## 7. Testing

- `clock.test.ts`: start/stop/restart with fake timers; single-interval guarantee.
- `useGameStore.test.ts` (node environment, `vi.useFakeTimers`):
  - initial state; Play → ticks at 600 ms; Pause stops ticks; Step in idle/paused/playing/finished; Reset in each state; finishing stops clock and sets `finished`
  - speed cycle and intervals 600/300/120, mid-play change gives a single interval
  - opponent change and belt change reset to `idle` and stop the clock; invalid belt unchanged; seq increments & resets
  - stale timer: after Reset no tick fires
- `viewModel.test.ts`: `areGridAdjacent` incl. row-end and ring-seam; `buildCellViews` for the initial match; joint flags for wrapped bodies; badge priority; dead Critters not drawn.
- Scene/UI: no unit tests for R3F rendering; verified manually via `npm run dev` plus `npm run build`. The effect-to-animation plan in `effects.ts` is data and gets a small test (durations capped to 80% of tick).

## 8. Decisions & open questions

| # | Topic | Decision / question |
|---|---|---|
| Q1 | **R3F vs CSS-grid board.** The source spec describes a CSS grid; the project rules and product overview say R3F 3D. | **Decided: R3F** for the arena (confirmed by owner), with DOM for header/controls. The view model is renderer-agnostic, so a CSS-grid fallback would only touch `scene/`. |
| Q2 | Bodies that wrap a row end (7→8) or the ring seam look split. | Accept for now: same-colored separate segments, no joint. Alternative later: short arrow markers at the wrap. |
| Q3 | Belt editing UI. | Deferred to the next spec; the store actions exist now. Until then the Player plays the default belt. |
| Q4 | `selectLockHolder` when both species hold a lock. | Not reachable: every successful Peek sets the actor's lock and nulls the other's, and no rule sets a lock otherwise, so at most one lock is ever non-null. The selector returns `'PLAYER' \| 'ENEMY' \| 'NONE'` and a unit test asserts this over a long simulation. |
| Q5 | Effects while a tick is shorter than the animation (4x). | Durations scale to ≤80% of tick; new effects settle the old ones first (Requirement 7.10). |
| Q6 | Match balance. | Separate from this spec; see the balance report discussion. Any engine rule change would be made in `core-simulation-engine` first, then flows through here. |


## 9. Implementation notes (groups 1-4)

- **Tile color vs. segment color:** the 64 floor tiles are static (always the empty color). Species colors live on the raised segment meshes standing on them, so no tile material depends on game state.
- **Badges are canvas sprites, not drei `<Html>`.** Under React StrictMode, drei `<Html>` content rendered intermittently in a headless browser, so badges are camera-facing sprites drawn on a 2D canvas (`badgeTextures.ts`, cached per badge type). The LOCKED pulse mutates the sprite scale in `useFrame` (ref mutation only, no React state).
- **Eyes are 3D primitives** (spheres, plus angry brow boxes for the Enemy), so no art is needed for the placeholder look. Sleeping eyes are flattened with no pupils.
- **Camera fit** is pure math in `cameraFit.ts` (unit tested) and applied by `CameraRig` through `useThree().get()`; the fit margin is 5%.
- **Scene registry:** every cell has a segment group (hidden when empty) registered in `sceneRegistry.ts` for the effect player in group 5.
