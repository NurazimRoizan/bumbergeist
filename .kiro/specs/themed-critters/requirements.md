# Requirements: Themed Critters (Mothers and Little Ones)

> Spec 3 of 5. Depends on **theme-foundation** (theme id, palette, species names). Independent of themed-ui-restyle. Feeds **themed-scene-fx** (the scene crossfade reuses the swap functions defined here). Decisions D1-D17 are in the "Series context and decision log" at the top of `theme-foundation/requirements.md`; read that first.

## Introduction

Today every Critter is built from rounded boxes (`src/scene/CritterSegment.tsx`). This spec replaces them with four cute characters built from Three.js geometry in code (no model files), in two theme families:

| | PLAYER | ENEMY |
| --- | --- | --- |
| **Spooky Toybox (dark)** | **Mother ghost** (head, big) + **little ghosts** (body) | **Mother jack-o'-lantern** (head, big) + **little jack-o'-lanterns** (body) |
| **Bath Time (light)** | **Mama rubber duck** (head, big) + **ducklings** (body) | **Mama crab** (head, big) + **baby crabs** (body) |

The head of each Critter is the "mother": clearly bigger than the body segments that follow it ("tails"). The engine's structure is unchanged: one head cell followed by body cells, with joints between grid-adjacent segments, status badges on the head, and effect animations targeting each cell's group.

Included:
- Four procedural models x two roles (mother, little one), plus joints that visually connect segments.
- A theme-aware render path in `CritterSegment` and a model factory.
- Faces and expressions: awake, sleepy, shielded, locked-on (spotted).
- Themed status badges (`!`, shield, `Zzz`).
- Idle animation (anime.js) that does not conflict with effect animations.
- Model swap on theme change (hook for the scene crossfade).
- Performance, disposal and silhouette (color-blind) checks.

Out of scope: board lighting, tiles, props and particles (themed-scene-fx); sounds (themed-audio); any change to `src/core/` or to what the view model exposes (it already gives `kind`, `species`, `jointNext`, `badge`).

Constraints: strict TypeScript, no `any`; anime.js mutates refs and never React-bound props; no `setState` / store updates in `useFrame`; `src/core` untouched.

## Glossary

- **Mother**: the head segment (`kind === 'HEAD'`).
- **Little one**: a body segment (`kind === 'BODY'`).
- **Segment group**: the per-cell `<group>` registered in `sceneRegistry`. The effect runner animates it (position, scale).
- **Visual root**: a child group inside the segment group that holds the model; the idle animation targets it, never the segment group.

## Requirements

### Requirement 1: Four characters, two roles each

**User Story:** As a player, I want to see a big mother leading her little ones, in a style that fits the world.

#### Acceptance Criteria

1. IN `spooky-dark`, PLAYER SHALL render as a mother ghost (head) and little ghosts (body); ENEMY SHALL render as a mother jack-o'-lantern (head) and little jack-o'-lanterns (body).
2. IN `bath-light`, PLAYER SHALL render as a mama rubber duck (head) and ducklings (body); ENEMY SHALL render as a mama crab (head) and baby crabs (body).
3. THE mother SHALL be visibly bigger than a little one in all four characters: at least 1.4x wider (the mother fills the tile, little ones about two thirds of it) and at least 2x taller, both measured on the full bounding box **including accessories** (stem, crown, bonnet, bow, eye-stalks) for both roles. A test SHALL assert these ratios from the built geometry.
4. THE mother SHALL have at least one extra feature that a little one lacks (ghost: ribbon bow and lashes; jack-o'-lantern: leafy crown and curled vine; duck: flower bonnet; crab: bigger claws and a shell flower), so it reads as a parent without relying on size.
5. A little one SHALL be a simplified, cuter version (bigger eyes relative to body, fewer details), not a scaled copy of the mother.
6. ALL characters SHALL be built from Three.js primitives and procedural geometry (lathe, sphere, capsule, cone, torus, extrusion); no model or texture files are required.
7. THE character SHALL look right from the fixed game camera (top-front, about 35 degrees tilt) and SHALL face the camera; no facing direction is shown (creatures are rotation-safe).
8. THE mother's maximum height SHALL be exported as a constant, and the camera fit's top height (`TOP_HEIGHT` in `GameCanvas`) SHALL use a constant derived from it that **includes the floating badge** (`CRITTER_TOP_HEIGHT`), so a tall head or its badge never leaves the frame.

### Requirement 2: Joints connect the family

**User Story:** As a player, I want to see which little ones belong to which mother.

#### Acceptance Criteria

1. WHEN a segment has a grid-adjacent `jointNext`, THE renderer SHALL draw a themed joint between the two segments: ghost = wispy tapered tail; jack-o'-lantern = curly green vine; duck = small water ripple; crab = a row of three opaque sea stones (D21; was a bubble chain).
2. A joint SHALL never be drawn between non-adjacent cells (unchanged behavior of the view model).
3. THE joint SHALL stay beneath the heads' and bodies' silhouettes (never visually larger than a little one).
4. Joints SHALL use the same segment group as today (they belong to the segment that owns `jointNext`), so effect animations move them together with the segment.

### Requirement 3: Faces and states

**User Story:** As a player, I want to read each creature's state from its face.

#### Acceptance Criteria

1. THE mother and little ones SHALL have faces with eyes; the enemy SHALL have a mischievous (not angry) look: slanted brows or a toothy grin that reads as cheeky.
2. WHEN `badge === 'SLEEPING'`, THE mother's eyes SHALL be closed arcs, and the body SHALL settle slightly (lower by a small amount via the visual root).
3. WHEN `badge === 'SHIELDED'`, THE mother SHALL be covered by a themed shield: dark = a little hooded bedsheet cap or leaf shield; light = a seashell dome. The shield SHALL be small enough not to hide the tile behind it.
4. WHEN `badge === 'LOCKED'` (spotted), THE mother SHALL show wide, round eyes and the pulsing target badge.
5. THE little ones SHALL show the same sleeping state (closed eyes) as their mother and no other badge. A body cell's own view has no badge, so `CritterLayer` SHALL derive a `familySleeping` flag per critter id from the head cell's `SLEEPING` badge and pass it to every segment of that critter (see design section 4).
6. State changes SHALL not remount the model; only the face parts and shield visibility change.

### Requirement 4: Themed badges and labels

**User Story:** As a player, I want the status icons above heads to match the world.

#### Acceptance Criteria

1. THE three head badges (`LOCKED`, `SHIELDED`, `SLEEPING`) SHALL have a themed look in each theme (dark: glowing eye-burst `!`, moon shield, `Zzz` cloud; light: bubble `!`, seashell, bubble `Zzz`), drawn with the 2D canvas into cached textures, keyed by `(badge, themeId)`.
2. Textures SHALL be created lazily and cached; a theme change SHALL use the other cache entries, not redraw.
3. THE badge sprite SHALL float above the mother's top, so its height SHALL derive from the mother's height constant, not a magic number.
4. THE `LOCKED` pulse SHALL remain a ref mutation inside `useFrame` (existing approach) or an anime.js loop; it SHALL not call setState.
5. Texts such as `!`, `?`, `Zzz` are allowed in art; no other words.

### Requirement 5: Idle animation without conflicting with effects

**User Story:** As a player, I want the creatures to feel alive, and I never want a bounce to fight a hammer smash.

#### Acceptance Criteria

1. EACH character SHALL have an idle loop on its **visual root**: ghost = float and sway; jack-o'-lantern = slow squash-and-stretch and glow flicker; duck = waddle (roll side to side) with a bob; crab = side-to-side shuffle of claws and eye-stalk wiggle.
2. Idle SHALL be implemented with anime.js, mutating `visualRoot.position/rotation/scale` and material emissive intensity through refs.
3. Idle SHALL NOT touch the segment group, so the effect runner's `WOBBLE`, `SHAKE`, `BUMP`, `SLIDE`, `POP_IN` and `POP_OUT` cues continue to work unchanged.
4. Neighboring segments SHALL use different phase offsets (derived from the cell index) so a family does not move in lockstep.
5. IDLE amplitude SHALL be small (position <= 0.06 units, rotation <= 6 degrees) so a creature never appears to leave its tile.
6. Idle SHALL not run for empty cells, SHALL pause while the tab is hidden and SHALL not run at all under `prefers-reduced-motion` (the model rests in its neutral pose).
7. Each animation handle SHALL be cancelled when a segment becomes empty, changes theme or unmounts; no handles leak (verifiable by a counter exposed to tests).
8. THE total number of concurrently running idle animations SHALL be bounded: one animation per visible segment, never more than 2 per segment.

### Requirement 6: Theme change swaps the models

**User Story:** As a player, I want my creatures to transform when I switch themes.

#### Acceptance Criteria

1. WHEN the theme changes, EACH visible segment SHALL replace its model with the other theme's model for the same species and role (mother or little one).
2. THE swap SHALL be exposed as an imperative `createThemeSwap(registry)` returning `{ shrink, grow, cancel }` (about 160 ms each way, anime.js on the visual roots), plus a `sceneThemeId` store that the scene follows instead of `themeId` (design section 6). Standalone (before themed-scene-fx), a `useThemeSwap` hook in `CritterLayer` runs shrink -> set `sceneThemeId` -> grow. When themed-scene-fx's `ThemeTransition` is built it takes over and `useThemeSwap` is removed; the two SHALL never run together.
3. UNDER reduced motion, THE swap SHALL be immediate.
4. A swap in the middle of an effect cue SHALL not break the cue: the effect runner keeps animating the same segment group, and only the visual root's children change.
5. A rapid toggle SHALL cancel the previous swap and end in the correct final theme.

### Requirement 7: Performance and memory

**User Story:** As a player on an iPad, I want a smooth game.

#### Acceptance Criteria

1. Geometries and materials SHALL be created once per `(theme, species, role)` and cached at module level; segments SHALL share them.
2. Cached resources SHALL not be disposed by React unmounting a single segment (use `dispose={null}` on primitives that reference cache entries); a `disposeThemeAssets(themeId)` function SHALL exist for tests and future use.
3. TRIANGLE budget: mother <= 4,000 and little one <= 1,500 triangles (reported by a test that counts `geometry.index`/`position`).
4. THE scene SHALL not add a dynamic light per Critter; glow SHALL come from emissive materials and sprites.
5. Draw calls: no more than 12 meshes per mother and 8 per little one (merge static parts with `mergeGeometries` where it helps).
6. Idle SHALL keep a steady 60 fps on a 6-cell Critter pair on a mid-range device (best effort; report the measurement or state it was not measured).

### Requirement 8: Readability and accessibility

**User Story:** As a player who can't tell some colors apart, I still want to know who is who.

#### Acceptance Criteria

1. THE player and enemy SHALL differ by **silhouette** (ghost = tall dome with wavy skirt vs pumpkin = wide ribbed sphere; duck = upright with a beak vs crab = wide with claws), by face and by a distinctive accessory, not only by hue.
2. A check SHALL render both species in grayscale (CSS filter or palette conversion in a debug script) and confirm they are distinguishable; the result SHALL be recorded in the task.
3. THE player and enemy head colors SHALL keep the 1.5:1 luminance ratio required by the foundation spec.
4. THE `!` target badge and the effect labels SHALL remain legible over every character.

### Requirement 9: Quality gates

#### Acceptance Criteria

1. `src/core/` SHALL be unchanged; the view model contract SHALL be unchanged.
2. `npm run build`, `npm run lint` and `npm test` SHALL pass.
3. PURE modules (`critterSpec`, `idlePlan`, `geometryBudget`) SHALL have Vitest tests in the node environment. Geometry factories that need only `three` (no DOM/WebGL) SHALL be tested for triangle counts and bounding sizes.
4. NO `any` types.
5. Manual checks in both themes: 1-cell, 3-cell and 6-cell Critters of each species; sleeping, shielded and locked; Bonk, Clone, Slide and Shell effects; the theme toggle mid-effect.

## Open questions (ask the owner; do not assume)

1. **Camera tilt.** If tall mothers hide too much of the tile behind them, the proposed fix is to reduce `CAMERA_TILT_DEG` in `GameCanvas` by about 5 degrees. That changes the whole game's look, so show the owner before changing it.
2. **Yellow duck vs coral crab.** Decision D4 fixes the duck as yellow. If the grayscale silhouette check (requirement 8.2) fails, report it with screenshots and propose a shape/luminance fix; do not recolor the duck.
3. **Character look.** After the first model of each character renders (tasks 2.4 and 3.4), show the owner screenshots (1, 3 and 6-cell Critters, both themes) and ask for feedback before polishing. Procedural models are easy to tweak; do not spend long polishing without a look from the owner.
4. **Enemy expression.** "Cheeky, not angry" is an assumption from the "cute mood" decision (D1). Confirm with the owner when the pumpkin and crab faces are first visible.
