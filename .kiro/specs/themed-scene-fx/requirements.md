# Requirements: Themed Scene and Effects

> Spec 4 of 5. Depends on **theme-foundation** (palette, `themeEpoch`) and **themed-critters** (`createThemeSwap`, `sceneThemeId`, `CRITTER_TOP_HEIGHT`). Independent of themed-audio. Shares the transparent-canvas decision (D12) with themed-ui-restyle's `ArenaBackdrop`. Decisions D1-D17 are in the "Series context and decision log" at the top of `theme-foundation/requirements.md`; read that first.

## Introduction

The 3D arena is a flat-lit grid of gray tiles. This spec makes the **place** itself themed:

- **Spooky Toybox (dark):** a cozy haunted nursery at night. Moonlight key light, warm candle glow, soft fog, dusky wooden-plank board with a quilted border, floating wisps and fireflies, cute props (jack-o'-lantern candles, a tiny gravestone toy, bunting of bats) placed outside the 8x8 play area.
- **Bath Time (light):** a sunny bathroom. Bright warm key light, a deep pool-blue checker board (decision D18) with grout, a soap-dish and tub-rim frame around the board, drifting soap bubbles, a rubber-duck-free prop set (sponge, soap, bubble clusters) so the characters stay the only ducks.

Also themed: effect overlays (peek ring, hammer, labels, pop-out ghosts), the win confetti, the theme-switch crossfade of the whole scene, and the performance budget that keeps this smooth on an iPad.

Included:
- A `SceneThemeConfig` (extending the foundation's placeholder) per theme: lights, fog, tile materials, frame, props, particles, effect style, confetti style.
- `ThemedStage` (lights/background/fog), `Board frame and props`, `Ambient particles`.
- Theme-aware `TileGrid` (tile colors, reach tints, tap feedback preserved).
- Theme-aware effect overlays in `EffectPlayer` and `badgeTextures` label textures.
- Themed confetti shapes (DOM, anime.js, existing `planConfetti`).
- A combined theme-switch crossfade with the critter swap.
- Reduced-motion, hidden-tab and performance handling.

Out of scope: critter models (themed-critters), UI chrome (themed-ui-restyle), sound (themed-audio), changing the camera angle other than the optional tilt reduction noted in themed-critters.

Constraints: strict TypeScript, no `any`; `src/core` untouched; anime.js animates refs and never React-bound transforms; no `setState` / Zustand updates inside `useFrame`; no per-frame allocations in hot paths.

## Glossary

- **Stage**: lights and fog (there is no Three.js background; see requirement 2.1).
- **Frame**: the decorative border around the 8x8 board.
- **Props**: decorative objects outside the playable cells.
- **Ambient particles**: background motion (wisps, fireflies, bubbles).
- **Cue style**: how a Cue from `effects.ts` (RING, LABEL, HAMMER_FLY, POP_OUT ...) looks in a theme.

## Requirements

### Requirement 1: Scene theme configuration

**User Story:** As a developer, I want all scene look-and-feel for a theme in one typed object.

#### Acceptance Criteria

1. `SceneThemeConfig` SHALL be a required, typed field of `ThemeDefinition` (replacing the foundation's empty placeholder) containing: lights, fog range, tile material parameters, frame parameters, prop list, particle parameters, cue style and confetti style.
2. A missing field in either theme SHALL be a compile error.
3. THE config module SHALL be pure data (no Three.js instances, only numbers, strings and enums) so it can be tested in the node environment; Three.js objects are built from it by components.
4. A pure validator SHALL assert sane ranges (intensities >= 0, particle counts under the budget, colors valid hex) and SHALL be tested for both themes.

### Requirement 2: Themed stage (lights and fog)

**User Story:** As a player, I want dark mode to feel like night and light mode to feel like day.

#### Acceptance Criteria

1. THE scene SHALL NOT draw an opaque background: the Canvas is transparent (`alpha: true`, `scene.background = null`) and the CSS `ArenaBackdrop` from themed-ui-restyle shows through (decision D12, confirmed). **Fog** color and range SHALL come from the active theme (`palette.sceneFog`; dark: soft near fog that blends into the night sky; light: light airy fog).
2. Dark lighting SHALL be: a low cool ambient/hemisphere light, a soft moonlit directional key light with shadows, a warm orange rim light from one side, and emissive glow from pumpkins and lanterns (no per-object point lights).
3. Light lighting SHALL be: a bright warm directional key light with soft shadows, a bright hemisphere light, a faint cool fill.
4. THE number of shadow-casting lights SHALL be at most 1 and the shadow map at most 1024x1024 (current setting).
5. WHEN the theme changes, THE fog, light colors and light intensities SHALL tween over about 350 ms (inside the 450 ms combined transition of requirement 7) using anime.js on a plain progress object and write the interpolated values to the Three.js objects by ref (`scene.fog`, light refs), not through React props.
6. UNDER reduced motion, THE stage SHALL change immediately.
7. THE tone mapping and color space settings SHALL be the same in both themes (no flicker on switch).

### Requirement 3: Themed board (tiles, frame and props)

**User Story:** As a player, I want the board to feel like a real toy place, with the 8x8 grid still easy to read.

#### Acceptance Criteria

1. TILE colors (`tile`, `tileAlt`, `grout`) SHALL come from the active palette; the 8x8 checker pattern SHALL stay clearly visible in both themes (contrast between alternating tiles >= 1.15:1 and tile vs grout >= 1.3:1).
2. Dark tiles SHALL read as soft wooden planks or a quilted rug; light tiles as glossy deep-pool-blue bath tiles with lighter blue grout (decision D18; colors from the palette, never pale tiles). This is done with material parameters (roughness, metalness 0, subtle `roughness` variation) and a small procedural canvas texture generated once per theme (no downloaded images).
3. THE existing tile behavior SHALL be preserved exactly: tap feedback (scale pulse and shake), sandbox start-cell placement, and the Bonk-reach tint. The tints SHALL come from `reachPlayer` / `reachEnemy` palette values.
4. Tile material updates on theme change SHALL be done on material refs (as `TileGrid` already does), not by re-rendering all 64 tiles.
5. A **frame** SHALL surround the 8x8 board: dark = quilted padded border with stitched corners; light = tub rim in white with chrome-colored corner knobs. The frame SHALL not overlap playable cells nor reduce the camera fit margin below the current value.
6. Each theme SHALL have 6 to 10 small **props** outside the board (dark: three candle-jack-o'-lanterns, a toy gravestone, a bat bunting string, a moon-shaped lamp; light: a soap bar, a sponge, a bubble cluster, a shampoo bottle, a blue swim ring, a small towel). Props SHALL be inside the camera view in landscape and MAY be cropped in portrait.
7. THE props SHALL be static meshes (or a few instanced meshes); their only motion is the ambient particles and optional gentle sway (< 0.03 units).
8. THE total scene (board + frame + props) SHALL stay under 60,000 triangles and 40 draw calls, excluding critters.

### Requirement 4: Ambient particles

**User Story:** As a player, I want a little life in the air around the board.

#### Acceptance Criteria

1. DARK: about 24 fireflies and 6 soft wisps drift slowly around the board; LIGHT: about 18 soap bubbles rise slowly and pop-fade near the top.
2. PARTICLES SHALL be rendered with a single `InstancedMesh` (or `Points`) per theme, with a hard cap of 40 instances, and SHALL be disposed when the theme changes away or the canvas unmounts.
3. MOTION SHALL be driven by one anime.js timeline whose `onUpdate` writes instance matrices (or positions) by ref; no React state holds particle data and no `useFrame` sets state.
4. THE particle layout and seeds SHALL come from a pure, seeded generator with tests (deterministic positions, within the volume above the board, none inside the playable plane).
5. PARTICLES SHALL not occlude Critters, tiles or badges (placed behind or high above, `depthWrite: false`, lower `renderOrder` than badges).
6. THE particle layer SHALL pause when the tab is hidden and SHALL not be created under `prefers-reduced-motion`.
7. NOTHING SHALL flash faster than 3 times per second (firefly blinks are slow fades).

### Requirement 5: Themed effect overlays

**User Story:** As a player, I want hits, peeks and pops to look like they belong to this world.

#### Acceptance Criteria

1. THE `effects.ts` planning (cue kinds, timings, `capDuration`) SHALL remain unchanged and its tests SHALL keep passing; only the **look** of each cue changes.
2. A `cueStyle` per theme SHALL define: ring color and shape (dark: lantern glow ring; light: sonar bubble ring), hammer sprite (dark: candy mallet; light: squeaky hammer), label texts and fills (BONK label: dark `BOO!`, light `BONK!`; the other labels `?` MISS, `Zzz`, shell, `!?` lock lost and `...` too far are the same in both themes), and the POP_OUT ghost look (dark: a puff of smoke; light: a pop of bubbles).
3. LABEL texts SHALL be limited to cartoon words and symbols allowed by `docs/assets-required.md` (`BONK!`, `Zzz`, `?`, `!`) plus the one new word `BOO!` (decision D15, confirmed). Label and hammer textures SHALL be generated into cached textures keyed by `(sceneThemeId, label)` and `(sceneThemeId, 'HAMMER')`. `docs/assets-required.md` SHALL be updated to list `BOO!` among the allowed words.
4. THE `EffectPlayer` pooled objects (ring, ghosts, label sprites, hammer) SHALL keep their identity across theme changes; only their materials/textures are swapped by ref.
5. THE POP_OUT cue SHALL still animate all up to 6 pooled ghosts and SHALL finish in the same time as today.
6. A theme change DURING an effect SHALL not strand an overlay visible: `settleAll()` runs on theme change, then the next effect uses the new style.
7. Effects SHALL remain understandable without color: the same shapes and timings as today.

### Requirement 6: Themed confetti

**User Story:** As a player, I want winning to throw a party in my world.

#### Acceptance Criteria

1. WHEN the player wins, THE existing DOM confetti burst SHALL use themed pieces: dark = stars, candy corn, small bats and orange/violet/mint pieces; light = soap bubbles, tiny rubber ducks and sky/yellow/coral pieces.
2. SHAPES SHALL be CSS/inline SVG (`clip-path`, border-radius or `data:` SVG), no files.
3. `planConfetti` (pure) SHALL stay deterministic; piece kind SHALL be chosen by an additional pure function `confettiKinds(themeId, count, rng)` with tests.
4. Reduced motion SHALL show no confetti (unchanged); cancel/cleanup behavior (reset, opponent change, unmount) SHALL be unchanged.
5. THE piece count SHALL stay <= 70 and the animation SHALL use `transform` and `opacity` only.

### Requirement 7: Combined theme switch

**User Story:** As a player, I want the world to change as one smooth moment.

#### Acceptance Criteria

1. WHEN the theme changes, ONE coordinated transition SHALL run (about 450 ms total): critters shrink (`createThemeSwap().shrink`), `sceneThemeId` flips at the midpoint, stage tween, tile/frame/prop material fade, particle layer crossfade, critters grow in the new model (`grow`). This `ThemeTransition` takes over from themed-critters' standalone `useThemeSwap`, which SHALL be removed in the same task; the two SHALL never run together.
2. THE order SHALL be: critters shrink -> stage and materials tween -> critters grow in the new model.
3. THE canvas SHALL NOT remount; the game store and playback SHALL continue (a running match keeps ticking; effect overlays are settled at the start of the switch).
4. A rapid toggle SHALL cancel the previous transition and end in the correct final theme with no stuck material, light intensity or particle layer.
5. UNDER reduced motion, THE switch SHALL be immediate.

### Requirement 8: Performance and safety

#### Acceptance Criteria

1. On the target iPad, the scene SHOULD hold 60 fps idle and 30 fps minimum during a theme switch (best effort; record the measurement or state it was not measured).
2. NO per-frame allocations in animation `onUpdate` callbacks (reuse `Matrix4`, `Vector3`, `Color` temporaries created once).
3. All procedural textures SHALL be generated once per theme and disposed on unmount via the cache cleanup.
4. `renderer.info` (calls, triangles) SHALL be read in a dev-only helper to confirm the budgets in 3.8, and the numbers SHALL be reported in the final task.
5. THE canvas SHALL keep `touch-action: none` and the existing tap behavior.

### Requirement 9: Quality gates

#### Acceptance Criteria

1. `src/core/` SHALL be unchanged; `effects.ts` tests SHALL pass unchanged.
2. `npm run build`, `npm run lint` and `npm test` SHALL pass.
3. NEW pure modules (scene config validator, particle layout, confetti kinds, cue style tables) SHALL have Vitest tests in the node environment.
4. NO `any` types.
5. Manual checks in both themes and both orientations: board readable, reach tint visible in the sandbox, every effect cue, win confetti, rapid theme toggling, reduced motion, hidden tab resume.

## Open questions (ask the owner; do not assume)

1. **Post-processing.** Decision D12 relies on a transparent canvas, which does not work well with post-processing (bloom, depth of field). None is planned. If anyone wants to add it later, stop and ask the owner, because the backdrop approach would need to change.
2. **Fog vs backdrop.** Fog color must blend into the CSS backdrop gradient; tune it in the browser and show the owner a screenshot of both themes before declaring task 2.3 done.
3. **Props.** The prop lists (requirement 3.6) are suggestions. After the first render, show the owner a screenshot and ask whether to add, remove or restyle props; props are decoration and easy to change.
4. **Performance trade-offs.** If the budgets (60k triangles, 40 draw calls, 60 fps idle) are missed on the owner's iPad or laptop, report the numbers and ask what to cut (particles, props, shadows) before cutting.
5. **Camera.** This spec does not change the camera. If props or the frame look cramped in portrait, ask before changing the camera angle or fit margin.
6. **Character defeat animations (possible later update).** The owner chose to keep the plan for now: POP_OUT stand-ins become themed puffs/bubbles (task 5.2) and the defeated creature itself does not animate. A later, more detailed update could give each character its own defeat (for example the ghost floats up and fades, the pumpkin squishes, the duck sinks, the crab scuttles off) within the existing cue duration. Not in scope; ask the owner before starting it.