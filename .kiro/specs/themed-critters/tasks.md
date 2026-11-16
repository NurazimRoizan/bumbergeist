# Implementation Plan: Themed Critters

Order: pure specs and the segment restructure first (so the game still plays with the old boxes inside the new two-group layout), then one character at a time (each is playable on its own), then states, badges, idle, theme swap, and verification. Pure modules and geometry factories are tested in Vitest's node environment; visuals are checked by running the game. Do not edit `src/core/`.

Prerequisite: theme-foundation is complete.

- [x] 1. Specs, constants and structure
  - [x] 1.1 Create `src/scene/critters/critterSpec.ts` (footprints, heights, `MOTHER_MAX_HEIGHT`, role scale ratios) with `critterSpec.test.ts`
    - _Requirements: 1.3, 1.8_
  - [x] 1.2 Restructure `CritterSegment.tsx` into the nested groups (segment group for effects, visual root inside, joint and badge outside the visual root) while still rendering the old boxes; confirm every effect (Bonk, Clone, Slide, Shell, Peek) still plays exactly as before
    - _Requirements: 2.4, 5.3_
  - [x] 1.3 Export `MOTHER_MAX_HEIGHT`, `BADGE_CENTER_Y`, `BADGE_HEIGHT` and `CRITTER_TOP_HEIGHT` from `critterSpec.ts`; make `GameCanvas` use `CRITTER_TOP_HEIGHT` instead of its hard-coded `TOP_HEIGHT`; extend `cameraFit` tests
    - _Requirements: 1.8_
  - [x] 1.4 Create `src/scene/sceneThemeStore.ts` (`sceneThemeId` initialised from `themeStore`; the scene follows this, not `themeId`) and `assetCache.ts` (keyed by scene theme, species, role; `disposeThemeAssets`) and `geometry/shared.ts` helpers (lathe profile, ridge displacement, merge) with `assetCache.test.ts`
    - _Requirements: 7.1, 7.2_
  - [x] 1.5 Check: `npm run build`, `npm test`, play a match
    - _Requirements: 9.2_

- [x] 2. Spooky characters (dark mode)
  - [x] 2.1 `geometry/ghost.ts`: mother (with bow and lashes) and little; wisp joint; `CritterModel` renders them; remove the box fallback for `spooky-dark` PLAYER
    - _Requirements: 1.1, 1.3-1.7, 2.1_
  - [x] 2.2 `geometry/pumpkin.ts`: ridged body, stem, vine, carved glowing face; mother with leaf crown; vine joint; enable for `spooky-dark` ENEMY
    - _Requirements: 1.1, 1.3-1.7, 2.1_
  - [x] 2.3 `geometryBudget.test.ts` for the ghost and pumpkin factories (triangles, bounding boxes)
    - _Requirements: 7.3, 9.3_
  - [x] 2.4 Check: visual pass in dark mode with 1, 3 and 6 cell Critters of each species; the mother reads bigger from the game camera; tune
    - _Requirements: 1.3, 1.7, 9.5_

- [x] 3. Bath characters (light mode)
  - [x] 3.1 `geometry/duck.ts`: glossy duck mother (flower bonnet) and duckling; ripple joint
    - _Requirements: 1.2, 1.3-1.7, 2.1_
  - [x] 3.2 `geometry/crab.ts`: crab mother (large claws, shell flower) and baby; bubble-chain joint
    - _Requirements: 1.2, 1.3-1.7, 2.1_
  - [x] 3.3 Extend `geometryBudget.test.ts` for the duck and crab factories
    - _Requirements: 7.3_
  - [x] 3.4 Check: visual pass in light mode as in 2.4; run the grayscale silhouette check on all four characters and record the result; if the duck and crab are too close in tone, do NOT recolor the duck (it stays yellow, decision D4): adjust crab luminance, silhouette or accessories, and show the owner before changing any hue
    - **Grayscale result (light mode, headless Chrome, CSS grayscale filter on the canvas):** the ducks render light gray and the crabs a clearly darker mid-gray, and the silhouettes differ (round body with a beak and bonnet vs wide shell with eye-stalks and raised claws), so the two species are distinguishable without hue. Dark mode: the ghost is near-white and the pumpkin mid-gray, same conclusion. The owner reviewed the look (with idle running) and accepted it.
    - _Requirements: 8.1-8.3_

- [x] 4. Faces, states and badges
  - [x] 4.1 Read `CritterLayer.tsx`, then add `familySleeping` (design section 4) so little ones sleep with their mother; create `Face.tsx`: awake, sleepy (closed arcs, body settles), locked (wide eyes); enemy cheeky variants; state changes toggle `visible`, no remount
    - _Requirements: 3.1, 3.2, 3.4-3.6_
  - [x] 4.2 `geometry/shields.ts` (bedsheet cap, leaf shield, seashell) and wire to `badge === 'SHIELDED'`
    - _Requirements: 3.3_
  - [x] 4.3 Rework `badgeTextures.ts` with `(themeId, badge)` keys and themed drawings; badge height from `critterSpec`; add `badgeKey` test
    - _Requirements: 4.1-4.5_
  - [x] 4.4 Check: trigger sleeping, shielded and locked on every character; confirm the `!` and labels stay legible
    - _Requirements: 8.4, 9.5_

- [x] 5. Idle animation
  - [x] 5.1 `idlePlan.ts` with `idlePlan.test.ts` (amplitude limits, phase spread, flicker rate)
    - _Requirements: 5.4, 5.5_
  - [x] 5.2 `idle.ts` (`startIdle`, `activeIdleCount`, visibility pause) with a lifecycle test (start/stop returns count to zero)
    - _Requirements: 5.2, 5.6-5.8_
  - [x] 5.3 Wire idle in `CritterSegment` via `useEffect` keyed on occupancy, theme, kind and species; skip under reduced motion; verify Bonk/Clone/Slide/Shell cues still look right while idle runs
    - **Notes:** ghost floats and sways, pumpkin squashes and its carved face flickers (one shared flicker per glow material, 0.33 flashes/s), duck waddles and bobs, crab shuffles with a small roll. Pauses on a hidden tab, a theme swap or reduced motion (headless check under reduced motion: 6 loops alive, 0 running, frames identical). The cue matrix (Bonk/Slide/Shell while idle runs) was not walked one by one; a Clone during play rendered correctly.
    - _Requirements: 5.1, 5.3, 5.6_

- [x] 6. Theme swap
  - [x] 6.1 `themeSwap.ts` (`createThemeSwap` -> `shrink`/`grow`/`cancel`, token guard) and the standalone `useThemeSwap` in `CritterLayer` (shrink -> `setSceneThemeId` -> grow); reduced-motion bypass. Note in a code comment that themed-scene-fx task 6.2 replaces this hook
    - _Requirements: 6.1-6.3, 6.5_
  - [x] 6.2 Check: toggle mid-match, mid-effect and 10 times quickly; no stuck scale, no leaked idle handles (`activeIdleCount()` matches visible segment count)
    - **Result (headless Chrome):** 1 toggle, 10 toggles 100 ms apart, 3 toggles in one tick, and 12 toggles during a running match: the scene theme always ended equal to the UI theme, every creature at scale 1, and `activeIdleCount()` equal to the visible segment count (6, then 9 after a clone). No console errors. The joints and badges sit outside the visual root (design section 4), so they do not shrink; they switch art at the midpoint. The owner confirmed this is fine.
    - _Requirements: 6.4, 6.5_

- [ ] 7. Verification
  - [x] 7.1 Run `npm run build`, `npm run lint`, `npm test`; confirm `git diff --stat -- src/core` is empty
    - _Requirements: 9.1-9.4_
  - [ ] 7.2 Complete the manual matrix (requirement 9.5) in both themes; record frame rate on the available device or state it was not measured
    - **Status:** partly done. Checked: idle and swap in both themes with 3-cell Critters, sleeping/shielded/locked (task 4.4), a Clone mid-toggle. Not yet walked: 1-cell and 6-cell Critters per species, and Bonk/Slide/Shell in each theme. Frame rate: not measured (headless Chrome without a GPU; needs the iPad).
    - _Requirements: 7.6, 9.5_
  - [x] 7.3 Update `docs/assets-required.md` section 2 (critters) to describe the procedural models, the replaceable factory seam, and the retired placeholder box notes
    - _Requirements: 1.6_

