# Design: Themed Critters

## 1. Overview

`CritterSegment` keeps its job (one `<group>` per board cell, registered in `sceneRegistry`, hidden when empty, memoized on the view fields). What changes is **what is inside** the group: a `CritterModel` chosen by `(themeId, species, role)`. Geometry is built procedurally in plain TypeScript factories (testable without WebGL), cached at module level, and rendered with R3F `<primitive>`/`<mesh>`.

```
src/scene/critters/
  critterSpec.ts         pure: sizes, heights, role scale constants, phase offsets
  geometry/
    ghost.ts             buildGhostMother(), buildGhostLittle()
    pumpkin.ts           buildPumpkinMother(), buildPumpkinLittle()
    duck.ts              buildDuckMother(), buildDuckLittle()
    crab.ts              buildCrabMother(), buildCrabLittle()
    joints.ts            buildWisp(), buildVine(), buildRipple(), buildBubbleChain()
    shields.ts           buildBedsheetCap(), buildLeafShield(), buildSeashell()
    shared.ts            lathe helpers, ridge displacement, merge helper
  assetCache.ts          getCritterAssets(themeId, species, role) -> { parts, materials }
  CritterModel.tsx       renders one cached model into the visual root
  Face.tsx               eyes/brows/mouth states (awake, sleepy, locked)
  idle.ts                anime.js idle controller (start/stop per visual root)
  idlePlan.ts            pure: per-species idle parameters and phase from cell index
  themeSwap.ts           createThemeSwap(registry) -> { shrink, grow, cancel } (section 6)
  (src/scene/sceneThemeStore.ts  lagging copy of themeId that the whole scene follows)
src/scene/CritterSegment.tsx   uses CritterModel, keeps registry + memo
src/scene/badgeTextures.ts     keyed by (badge, themeId)
```

`CritterSegment.tsx` stays the single entry point so `CritterLayer` and `effectRunner` do not change.

## 2. Size language

Board units: a cell is 1.0, a tile is 0.94. The mother must read as bigger, but a footprint above one cell would overlap neighbors and the camera tilt would hide the tile behind it. So "bigger" is achieved by **wider (to the tile edge), much taller, and with more features**, while little ones are shrunk.

| Role | Footprint (diameter) | Height | Notes |
| --- | --- | --- | --- |
| Mother | 0.92 | whole bounding box 0.95-1.15 **including** accessories (stem, crown, bonnet, bow, eye-stalks) | `MOTHER_MAX_HEIGHT = 1.15` exported |
| Little one | 0.60 | whole bounding box 0.42-0.46 **including** its own stem / eye-stalks | cute proportions: head-like body, large eyes |
| Joint | 0.14-0.2 thick | 0.12 | below both silhouettes |

The previous constants (head 0.9 x 0.4, body 0.86 x 0.3) are retired. `GameCanvas`'s `TOP_HEIGHT` (currently 0.5, which never accounted for the badge) becomes `CRITTER_TOP_HEIGHT = BADGE_CENTER_Y + BADGE_HEIGHT / 2` where `BADGE_CENTER_Y = MOTHER_MAX_HEIGHT + 0.12` and `BADGE_HEIGHT = 0.4`; all three constants live in `critterSpec.ts`. The `cameraFit` test is extended. The mother is a tall figure standing in the tile; with the 35 degree tilt the tile behind her is partly hidden. Mitigation: mothers are slightly slimmer toward the top (ghost dome, pumpkin is wide but only 0.7 high, duck head is small on top of body) so the occlusion stays under about 0.35 of a tile. Verified visually in the manual check; if it is a problem, the tilt can be reduced by 5 degrees in `GameCanvas` (one constant).

## 3. Characters

All use `MeshStandardMaterial` (or `MeshPhysicalMaterial` for the duck's glossy clearcoat if the budget allows). `flatShading: false`, soft normals. Colors come from the palette (`getPalette()` at cache-build time) so the cache is keyed by theme.

### 3.1 Ghost (dark, PLAYER)

- **Body:** `LatheGeometry` with a profile: round dome top, gentle taper, then a wavy skirt (5 lobes) created by displacing the bottom ring's radius with `cos(5 * theta)`. Material: `player` color, `emissive` the same color at 0.25, roughness 0.6. Kept opaque (no transparency) to avoid sorting artifacts with the sprites and effect overlays; a soft translucent feel comes from emissive and a lighter belly gradient via vertex colors.
- **Face:** two tall oval eyes (dark ink), pink `playerAccent` blush discs, small "o" mouth.
- **Mother extras:** ribbon bow (two small cones + sphere) on the dome, long lashes (thin boxes); body 0.92 x 0.95.
- **Little:** 0.60 x 0.42, no skirt detail beyond 3 lobes, bigger eyes, no extras.
- **Joint (wisp):** tapered ellipsoid curve (scaled sphere chain of 3) with lower emissive.

### 3.2 Jack-o'-lantern (dark, ENEMY)

- **Body:** `SphereGeometry` (48x32) scaled to a squashed pumpkin (y x 0.78); vertex displacement `r *= 1 + 0.06 * cos(8 * phi)` for 8 ridges. Material `enemy`, roughness 0.5.
- **Stem:** short rotated cylinder with a slight bend, `enemyAccent` green; a curly vine from a torus section.
- **Face:** carved triangle eyes and a wide toothy grin: flat extruded shapes sunk 0.02 into the surface, emissive warm yellow (`#FFD166`) at 1.2 so it glows without a point light; a faint additive sprite behind the face for glow.
- **Mother extras:** leaf crown (4 flattened green ellipsoids), bigger curled vine; 0.92 wide, 0.70 high + stem and crown to 0.95-1.1.
- **Little:** simple two-triangle eyes and a smile, stem only.
- **Joint (vine):** curly green tube (`TubeGeometry` on a 3-point curve).

### 3.3 Rubber duck (light, PLAYER)

- **Body:** squashed sphere (x1, y0.8, z1.15) plus a smaller head sphere offset up and forward; MeshPhysical with `clearcoat 0.8`, `roughness 0.3` for the rubber sheen; `player` yellow.
- **Beak:** two flattened half-spheres in `playerAccent` orange (upper bigger).
- **Wing:** a flattened ellipsoid on each side; tail: a small cone back.
- **Face:** round black eyes with a white highlight dot, blush discs.
- **Mother extras:** flower bonnet (torus ring brim plus 3 small colored spheres), larger size.
- **Little:** same silhouette at 0.60, bigger head ratio, no bonnet.
- **Joint (ripple):** a flat torus ring (light blue, semi-opaque, `depthWrite: false`), radius 0.18.

### 3.4 Crab (light, ENEMY)

- **Body:** wide dome (squashed sphere x1.15, y0.55) `enemy`; belly rim in `enemyBody`.
- **Eyes:** two eye-stalks (thin cylinders) with big white eyes on top, black pupils.
- **Claws:** two arms (capsule) ending in a claw built from two scaled spheres with a gap (a "C" shape), tips in `enemyAccent`.
- **Legs:** 3 thin capsules per side, angled; merged into one geometry.
- **Face:** a small cheeky smile line under the eyes.
- **Mother extras:** claws 1.4x larger, a small shell-flower on the back; width 0.92, height 0.6 with stalks to 0.95-1.0.
- **Little:** tiny claws, stalks, no legs beyond two stubs.
- **Joint (bubbles):** three small spheres (translucent, `depthWrite: false`), radius 0.05-0.08.

### 3.5 Shields

`SHIELDED` draws a themed cap over the mother's top: dark = a hooded bedsheet cap (cone with a wavy rim, white) for the ghost and a leaf umbrella (flattened cone) for the pumpkin; light = a seashell dome (lathe with 8 ribs, pink) for both. They are separate meshes with `visible` toggled by the badge (state change, no remount).

## 4. Model structure inside the segment group

```
<group ref={registerSegment} position={cellWorld} visible={occupied}>   <- effect runner animates this
  <group ref={visualRoot}>                                                <- idle + theme-swap animate this
    <CritterModel sceneThemeId species role />                            <- cached meshes
    <Face ... />
    <Shield visible={badge==='SHIELDED'} />
  </group>
  <Joint ... />        (sits on the segment group, not the visual root, so idle sway doesn't detach it)
  <StatusBadge ... />  (only for the mother)
</group>
```

Key decision: two nested groups separate **cue animations** (outer, owned by `effectRunner`) from **idle and theme-swap animations** (inner). This honors the project rule (React never binds animated transforms; anime.js owns them) and removes the conflict between continuous idle and discrete effects. The `visualRoot` ref is created in `CritterSegment` and passed to `idle.ts`.

JSX props on both groups are constants (initial `position`, `scale=1`); only anime.js mutates them afterwards.

### Family state (sleeping little ones)

Only a head's `CellView` carries a `badge` (see `badgeFor` in `viewModel.ts`); body cells have `badge: null`. To close the little ones' eyes when their mother sleeps, `CritterLayer` builds, from the 64 views it already has, a `Set` of critter ids whose head has `badge === 'SLEEPING'` and passes `familySleeping: boolean` to every `CritterSegment` of that critter (using `view.critterId`). `sameView` in the memo compare includes `familySleeping`. Read `CritterLayer.tsx` first to see how the views reach it before changing it; if the structure differs from this description, ask rather than assume.

## 5. Idle controller

```ts
// idle.ts
export interface IdleHandle { stop(): void }
export function startIdle(root: Object3D, plan: IdlePlan, materials: IdleMaterials): IdleHandle
export function activeIdleCount(): number   // for tests and leak checks
```

`idlePlan.ts` (pure):

```ts
export interface IdlePlan {
  readonly periodMs: number;
  readonly bob: number;        // y amplitude, <= 0.06
  readonly sway: number;       // z-rotation radians, <= 6 deg
  readonly squash: number;     // scale y delta, e.g. 0.04
  readonly glow?: { min: number; max: number };   // emissive range (pumpkin, ghost)
  readonly phaseMs: number;    // from cell index
}
export const idlePlanFor = (themeId, species, role, cellIndex): IdlePlan
```

Per character: ghost = bob + slow sway; pumpkin = squash + glow flicker (irregular: two glow keyframes with different eases, never >3 flashes/s); duck = roll +-5 degrees with 1 bob; crab = x shuffle +-0.03 and a claw-ish rotation (eye-stalk wiggle via rotation of a stalk child if exposed, otherwise whole-body micro rotation).

Implementation: one `animate(root, { y: [...], rotateZ: [...], scaleY: [...], duration, loop: true, alternate: true, ease: 'inOutSine', delay: phaseMs })` per visible segment. The glow tween targets the cached emissive intensity on a **per-theme-per-role material clone** if needed (shared cached material would flicker in lockstep, so the pumpkin mother's glow material is per-segment; little ones share and flicker together, which is acceptable and cheaper; documented trade-off).

Start/stop: `CritterSegment` runs a `useEffect` keyed on `(occupied, themeId, kind, species)`: start on occupied (unless reduced motion or hidden), stop in the cleanup. A single module-level `visibilitychange` listener pauses/resumes all via `activeHandles`. `activeIdleCount()` returns the set size for tests.

Reduced motion: the effect does not start; the model is in neutral pose.

## 6. Theme swap

The 2D UI follows `themeStore.themeId` instantly, but the 3D scene follows a **lagging copy** so old models can shrink away before the new ones appear (see theme-foundation design section 4).

```
src/scene/sceneThemeStore.ts   Zustand: { sceneThemeId: ThemeId; setSceneThemeId(id) }   initial = current themeId
src/scene/critters/themeSwap.ts
  export interface ThemeSwap { shrink(ms: number, onDone?: () => void): void; grow(ms: number): void; cancel(): void }
  export function createThemeSwap(registry: SceneRegistry): ThemeSwap
```

- Everything in the scene that picks a model, texture or style by theme (`CritterModel`, cue label textures, frame/props visibility, particles) reads `sceneThemeId` with a primitive selector, never `themeId`.
- `shrink` animates every visual root's scale to 0.01 with anime.js (`inBack`); `grow` animates back to 1 (`outBack`). Both cancel any running swap animation first, so a rapid toggle always ends in the right state (a monotonically increasing token guards every `onDone`).
- **Standalone behavior (this spec):** a `useThemeSwap` hook in `CritterLayer` subscribes to `themeEpoch` outside React and runs: `cancel()` -> `shrink(160, onDone)`; in `onDone`, `setSceneThemeId(themeId)` (React re-renders the new models at scale 0.01 because the visual roots are still scaled down) -> next animation frame -> `grow(160)`. Under reduced motion it just calls `setSceneThemeId` immediately.
- **Handoff to themed-scene-fx:** when that spec's `ThemeTransition` is built (its task 6.2), it takes over: it calls `shrink`/`grow` itself, sets `sceneThemeId` at the midpoint, and **removes** `useThemeSwap` from `CritterLayer`. The two must never run together.
- Setting `sceneThemeId` from an anime.js completion callback is a normal React state update outside `useFrame`, which the project rules allow.
- A swap in the middle of an effect cue does not break the cue: the effect runner animates the segment group, the swap animates only the visual root.
## 7. Badges

`badgeTextures.ts` keeps the canvas approach and adds a theme parameter. Cache key: `${themeId}:${badge}`. Draw functions per theme share the pill/glyph helpers but differ in fill, outline (theme `ink` for light, `border` glow for dark) and glyph (`!` as a burst vs bubble; shield as moon vs seashell; Zzz as cloud vs bubble). Badge y position = `BADGE_CENTER_Y` from `critterSpec` (same constant the camera fit uses). The `LOCKED` pulse stays in `useFrame` as a scale mutation on a ref (allowed by the project rule since it sets no React state).

## 8. Performance and disposal

- `assetCache.ts`: `Map<string, Assets>` keyed `${sceneThemeId}:${species}:${role}`. Each entry holds merged `BufferGeometry` per part group and its materials.
- Static parts of a character (legs, wings, ridges, stems) are merged with `BufferGeometryUtils.mergeGeometries` after assigning material groups, so a mother is about 6-10 meshes.
- Eyes/brows/mouth (state-dependent) are small separate meshes toggled by `visible`.
- `dispose={null}` on `<primitive>` / mesh geometry props that refer to cache entries.
- `disposeThemeAssets(themeId)` disposes geometries and materials; it is called in tests, and not on theme switch (both themes stay cached; memory is small).
- A test counts triangles via `geometry.index?.count / 3 ?? position.count / 3` per factory and asserts the budgets from requirement 7.3.

## 9. Testing plan

Node environment only (three's geometry classes work without WebGL):

1. `critterSpec.test.ts`: mother/little ratios >= 1.4 wide, >= 2 high; `MOTHER_MAX_HEIGHT` consistent with the built geometry's bounding box (+ tolerance).
2. `geometryBudget.test.ts`: triangle counts under budget for the 8 factories; bounding boxes within the footprint (0.92 / 0.60) so models never exceed their tile.
3. `idlePlan.test.ts`: amplitudes within limits for all combos; neighbors get different phases; glow changes at most 3 times per second.
4. `assetCache.test.ts`: same key returns the same object; different themes return different objects; `disposeThemeAssets` disposes.
5. `cameraFit.test.ts` extended: the tallest object includes the badge so the head never leaves the frame.
6. `badgeTextures` key logic tested via a pure `badgeKey(themeId, badge)`.
7. Idle lifecycle (`startIdle` / `stop`): uses animejs in node with a fake object3D-like (position/rotation/scale vectors); asserts `activeIdleCount()` returns to 0 after stop.

Visual checks (manual): per section 9 of the requirements and the grayscale silhouette check (requirement 8.2).

## 10. Risks

| Risk | Mitigation |
| --- | --- |
| Tall mothers hide the tile behind them under the 35 degree tilt | Keep tops slim; tilt constant reducible; manual check with a mother adjacent to a little one |
| Procedural models look crude | Start with simple shapes that match the "cute toy" look; geometry factories are isolated so a character can be upgraded or replaced by a GLB without changing the rest |
| Idle animation fights effect cues | Nested groups (section 4) |
| Same-material glow flicker looks synchronized | Per-segment material for mothers; accepted for little ones |
| Yellow duck vs coral crab too similar for some players | Duck stays yellow (decision D4). Silhouette and accessories differ; grayscale check; if it fails, adjust shape, accessories or luminance and ask the owner, never recolor the duck |
| Geometry creation cost at startup | Built lazily per `(theme, species, role)`, about 8 small builds; the second theme builds on first toggle (a few ms), not at load |
