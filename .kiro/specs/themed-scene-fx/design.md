# Design: Themed Scene and Effects

## 1. Overview

The scene tree today is `Canvas > lights, CameraRig, BoardScene(TileGrid, CritterLayer, EffectPlayer)`. The new tree adds three siblings and parameterizes the rest, without remounting anything on theme change:

```
<Canvas>
  <ThemedStage />            lights and fog (tweened by ref); no opaque background (decision D12)
  <CameraRig />              unchanged
  <BoardScene>
    <TileGrid />             colors by palette; ref-based retint
    <BoardFrame />           NEW  quilted border / tub rim
    <Props />                NEW  themed props (static)
    <AmbientParticles />     NEW  fireflies/wisps or bubbles (InstancedMesh)
    <CritterLayer />         themed-critters
    <EffectPlayer />         themed cue styles
  </BoardScene>
  <ThemeTransition />        NEW  orchestrates the combined switch (renders null)
</Canvas>
```

Both stages' objects exist in the tree at all times where cheap (lights), or are built for the active theme and cross-faded in place (props and particles keep one set per theme, only the active set visible, opacity tweened). This avoids remounting and gives the crossfade something to fade between.

```
src/scene/stage/
  sceneConfig.ts        pure data: SCENE_CONFIGS: Record<ThemeId, SceneThemeConfig>; types
  sceneConfigValidate.ts pure: validateSceneConfig()
  ThemedStage.tsx
  stageTween.ts         pure-ish: lerp helpers over plain {r,g,b} and numbers
  BoardFrame.tsx   frameGeometry.ts
  Props.tsx        propsLayout.ts    (pure positions)    propBuilders.ts (geometry factories)
  AmbientParticles.tsx  particleLayout.ts (pure, seeded)  particleMotion.ts
  tileTextures.ts       procedural canvas textures (planks, quilt, bath tile), cached per theme
  ThemeTransition.tsx   transitionPlan.ts (pure: phases and timings)
src/scene/cues/
  cueStyle.ts           pure data per theme
  labelTextures.ts      (sceneThemeId, label) and (sceneThemeId, HAMMER) cache; moves label and hammer drawing out of badgeTextures
src/ui/confettiKinds.ts  pure
```

## 2. Scene config

```ts
export interface SceneThemeConfig {
  // No background field: the canvas is transparent (D12); fog color comes from palette.sceneFog.
  readonly fog: { near: number; far: number };
  readonly lights: {
    ambient: { color: string; intensity: number };
    hemisphere: { sky: string; ground: string; intensity: number };
    key: { color: string; intensity: number; position: readonly [number, number, number] };
    rim: { color: string; intensity: number; position: readonly [number, number, number] } | null;
  };
  readonly tiles: { roughness: number; texture: 'planks' | 'quilt' | 'bath'; thickness: number };
  readonly frame: { kind: 'quilt' | 'tubRim'; color: string; accent: string };
  readonly props: readonly PropSpec[];
  readonly particles: { kind: 'fireflies' | 'wisps' | 'bubbles'; count: number; color: string; size: number }[];
  readonly cues: CueStyle;
  readonly confetti: ConfettiStyle;
}
```

Starting values (tune in the browser):

| | Dark | Light |
| --- | --- | --- |
| Fog range (color from `palette.sceneFog`) | near 14, far 38 | near 20, far 55 |
| Ambient | `#6C63B5` @ 0.35 | `#FFFFFF` @ 0.55 |
| Hemisphere | sky `#7B8CFF` / ground `#2A1F4F` @ 0.4 | sky `#DDF1FF` / ground `#FFF3D6` @ 0.7 |
| Key | `#BFD0FF` @ 0.9 from (-4, 10, 5) | `#FFF4D9` @ 1.25 from (4, 10, 6) |
| Rim | `#FF9A3C` @ 0.7 from (5, 3, -3) | none |
| Particles | 24 fireflies `#FFE08A`, 6 wisps `#CFC4FF` | 18 bubbles `#FFFFFF` (opacity 0.5) |

`validateSceneConfig` checks ranges and returns a list of problems; the test expects an empty list for both themes. It also checks `particles` total <= 40 and the props count 6..10.

## 3. ThemedStage

`ThemedStage` renders the lights once (ambient, hemisphere, key with shadow, rim), all via refs. It reads the config for the initial render and never receives reactive props afterwards. When the theme changes, the stage does **not** subscribe on its own: `ThemeTransition` (section 8) calls `stage.tweenTo(progress)` as part of the single combined switch, so the stage, tiles, frame and props cannot desync. The tween itself is:

1. Convert from/to colors to RGB arrays once.
2. `animate(progress, { t: [0, 1], duration: 350, ease: 'inOutSine', onUpdate })` where `progress` is a plain `{ t: 0 }`. The `onUpdate` lerps into pre-allocated `Color` temporaries and writes `scene.fog.color`, `fog.near/far`, each light's `color` / `intensity` / `position`.
3. The rim light's intensity fades to 0 in light mode (the light always exists; no add/remove).

`scene` and `gl` come from `useThree((s) => s.scene)` read once in an effect (not subscribed to re-render). `toneMapping` and `outputColorSpace` stay as R3F defaults.

## 4. Board, frame and props

### Tiles
`TileGrid` already owns `materials` refs. Changes:
- `MeshStandardMaterial` per tile keeps `color`, but base colors and the checker alternation come from `getPalette().tile` / `tileAlt` at use time (`tileBase(index)`); a `retint()` runs on theme change, fading material colors over the same 350 ms phase with the same progress object as the stage (via `ThemeTransition`).
- A shared procedural `map` per theme (256x256 canvas: wood grain lines / quilt diamonds / glossy bath tile bevel) generated by `tileTextures.ts`, multiplied by the tile color. One texture shared by all tiles. `roughness` from config.
- Existing: tap feedback, `reachSource`, `onTileTap`, reduced-motion checks stay as they are.

### Frame
A `BoardFrame` of four box/rounded-box bars around the 8x8 plane (half-extent `BOARD_HALF_EXTENT + 0.25`), plus four corner pieces. Dark: padded quilted bars (rounded boxes, `frame.color` with stitch lines as thin lighter boxes); light: white tub rim (rounded boxes with a high-clearcoat material) and four chrome knobs. Both frames exist; the inactive one has `visible=false`. Opacity cannot be cross-faded cheaply on opaque meshes, so the frame uses a scale pop (0.01 to 1) in phase 3 of the transition (section 8) instead.

Budget check: the frame is under 2,000 triangles per theme.

### Props
`propsLayout.ts` (pure) computes positions on a ring just outside the frame, with a minimum distance from the board and from each other, plus a keep-out in the camera's front-bottom band so nothing blocks the tiles near the viewer. `propBuilders.ts` has small factories (candle-jack-o'-lantern = tiny pumpkin + flame sprite; gravestone = rounded box + cross-cut; bat bunting = string + triangles; moon lamp = sphere + glow sprite; soap bar = rounded box + bubbles; sponge = box with holes via bumps; shampoo bottle = capsule + cap; towel = folded box). Each prop is under 1,000 triangles. Props merge into one geometry per theme where possible.

Candle flames flicker (opacity/scale loop by anime.js on the sprite ref, slow, no strobing); other props are static.

## 5. Particles

`particleLayout.ts` (pure, seeded `mulberry32`): returns `Particle[]` with `home` (x, y, z), `radius`, `speed`, `phase`. Rules:
- x, z within `BOARD_HALF_EXTENT * 1.6`; y in 1.0..4.5 above the plane (never in the playable plane or below it);
- no particle within 0.5 of a head cell column at y < 1.3 (keeps Critters and badges unobstructed; checked statically against the board bounds).

`AmbientParticles` creates one `InstancedMesh` per theme (sphere geometry 8x6; `MeshBasicMaterial`, additive blending for fireflies/wisps, normal translucent for bubbles; `depthWrite: false`; `renderOrder` 1 so badges at 9-10 stay in front). A single `animate(clock, { t: [0, 1], duration: 12000, loop: true, ease: 'linear', onUpdate })` writes `setMatrixAt` from preallocated `Object3D` and `Matrix4`, then sets `instanceMatrix.needsUpdate`. Firefly glow = per-instance scale breathing (period 2.5-5 s, so < 0.4 Hz). Bubbles rise and wrap with a pop-fade scale at the top.

Lifecycle: start on mount of the active layer; cancel on unmount, on `document.hidden`, on reduced motion; resume when visible.

## 6. Cue styles

`effectRunner.ts` and `EffectPlayer.tsx` animate pooled objects; this spec replaces only what they show.

```ts
export interface CueStyle {
  ring: { color: string; innerRadius: number; outerRadius: number; shape: 'ring' | 'bubble' };
  hammer: 'candyMallet' | 'squeakyHammer';
  labels: Record<OverlayLabel, { text: string; fill: string; stroke: string }>;
  popOut: { kind: 'smoke' | 'bubbles'; color: string };
}
```

- `labelTextures.ts`: `getLabelTexture(sceneThemeId, label)` replaces the current `getLabelTexture(label)`, and `getHammerTexture(sceneThemeId)` replaces `getHammerTexture()` (both currently live in `badgeTextures.ts`; the badge drawing stays there under themed-critters). Cache keys are `${sceneThemeId}:${label}` and `${sceneThemeId}:HAMMER`.
- `EffectPlayer` keeps the same pooled objects (identity stable across themes). `ThemeTransition` calls `runner.settleAll()` in phase 0; when `sceneThemeId` flips at the midpoint, `EffectPlayer` swaps `material.map` / `material.color` on the pooled sprites and the ring by ref (it subscribes to `sceneThemeId`, not `themeEpoch`). The textures for both themes are created lazily.
- POP_OUT ghosts are currently boxes. They become soft spheres (smoke puff: grayish-violet; bubbles: translucent white) with the same pool of 6 and the same animation, only different geometry/material. If the geometry swap is costly, the pooled mesh is a sphere in both themes and only the material differs.
- `capDuration`, `BASE_DURATION_MS`, `planEffect` untouched.

## 7. Confetti

`Confetti.tsx` keeps the structure (DOM spans, anime.js, cleanup). Changes:
- `confettiKinds(themeId, count, rng)` (pure) returns a kind per piece: dark: `star | candyCorn | bat | dot`; light: `bubble | duck | dot | flower`.
- A class per kind, defined in CSS with `clip-path` or an inline SVG data URI as background, sized from the piece size; colors from `ConfettiStyle.colors` (palette-derived).
- Count, timing and cleanup unchanged; `prefers-reduced-motion` unchanged.

## 8. Combined transition

`ThemeTransition` subscribes to `themeEpoch` outside React and runs one plan from `transitionPlan.ts` (pure, tested). It **owns** the whole switch: it replaces themed-critters' standalone `useThemeSwap` hook (that hook is deleted in task 6.2 of this spec; the two must never run together).

| Phase | Start (ms) | Duration | What |
| --- | --- | --- | --- |
| 0 | 0 | 0 | `settleAll()` for effects; cancel the previous transition (token) |
| 1 | 0 | 160 | critters shrink (`createThemeSwap(registry).shrink(160)`); old theme's particles fade out |
| 2 | 160 | 0 | **midpoint:** `setSceneThemeId(next)`. React re-renders models, label/hammer textures, frame/props visibility from the new `sceneThemeId` (critter roots are still at scale 0.01, so nothing pops) |
| 3 | 100 | 350 | stage tween (fog, lights), tile retint, frame/props pop swap (old scale down, new scale up), ends at 450 |
| 4 | 260 | 190 | critters grow in the new model (`.grow(190)`); new particles fade in, ends at 450 |

Total 450 ms. A transition token (incrementing integer) guards every callback so a later toggle wins. Reduced motion: apply the final state immediately (`setSceneThemeId`, final lights, final tile colors, no shrink/grow). The same `progress` object drives the stage and tile retints so they cannot desync.
## 9. Performance

- One shadow-casting light, 1024 map (unchanged).
- Each tile keeps its own material (needed for the per-tile tint, as today): 64 materials, one shared texture per theme.
- Particle layer: 1 draw call; frame + props: <= 20 draw calls per active theme (inactive hidden).
- `renderer.info` is read in a dev-only `SceneStats` helper (guarded by `import.meta.env.DEV`) and logged on demand; the final task records the numbers.
- Temporaries (`Color`, `Matrix4`, `Object3D`, `Vector3`) are module-level and reused.

## 10. Testing plan

Node environment:
1. `sceneConfigValidate.test.ts`: both configs valid; invalid examples rejected.
2. `particleLayout.test.ts`: deterministic by seed; within bounds; none in the playable plane; total <= 40.
3. `propsLayout.test.ts`: count 6..10, min spacing, outside the frame, outside the front keep-out band.
4. `transitionPlan.test.ts`: phase order and totals; reduced-motion plan is one immediate step.
5. `cueStyle.test.ts`: every `OverlayLabel` has a style in both themes; label texts are in the allowed set.
6. `confettiKinds.test.ts`: deterministic for a seeded rng; kinds belong to the theme.
7. `stageTween.test.ts`: lerp endpoints and midpoint; color conversion round trip.
8. `effects.test.ts` unchanged and passing.
9. `tileTextures` and canvas work are manual checks (no DOM in tests).

## 11. Risks

| Risk | Mitigation |
| --- | --- |
| Frame + props + particles push iPad below 60 fps | Hard budgets in the validator; dev stats; props merge; particles are one instanced draw |
| Fog or dark lighting makes tiles hard to read | Contrast rules on tile colors; fog far enough; manual check on a real display |
| Prop clutter hides tiles in portrait | Keep-out band; props can be cropped by the camera |
| Retinting 64 materials per frame | One progress object, preallocated colors, 350 ms only |
| Combined transition desync on rapid toggles | Token-guarded callbacks; pure plan; final state forced at the end |
