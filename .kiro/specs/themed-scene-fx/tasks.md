# Implementation Plan: Themed Scene and Effects

Order: pure config and tests first, then the stage (visible win immediately), then board/frame/props, particles, effect cues, confetti, the combined transition and last the performance report. After each step the game builds and plays in both themes. Do not edit `src/core/`.

Prerequisites: theme-foundation complete. themed-critters complete for task 6 (`createThemeSwap`, `sceneThemeStore`, `CRITTER_TOP_HEIGHT`); tasks 1-5 do not need it, but every scene component that picks a look by theme must read `sceneThemeId` (created in themed-critters task 1.4). If themed-critters is not built yet, create `sceneThemeStore.ts` here exactly as specified in `themed-critters/design.md` section 6 and tell the owner.

- [ ] 1. Scene configuration
  - [x] 1.1 Create `src/scene/stage/sceneConfig.ts` (types per design section 2, both configs) and make `scene` a required typed field of `ThemeDefinition` (replacing the foundation placeholder)
    - _Requirements: 1.1-1.3_
    - Note: SceneThemeConfig and both configs live in src/scene/stage/sceneConfig.ts; themes.ts re-exports the type and uses SCENE_CONFIGS (the placeholder is gone). Added fields beyond design section 2: PropSpec.scale, ParticleSpec.opacity, ConfettiStyle.kinds. Label text 'TOO FAR' is kept as it is drawn today (the spec's '...' is not used); revisit in 5.1 allow-list. SHELL has empty text (art comes from the shield badge).
  - [x] 1.2 Create `sceneConfigValidate.ts` with `sceneConfigValidate.test.ts` (valid for both themes; invalid cases rejected)
    - _Requirements: 1.4_
    - Note: validateSceneConfig returns a problem list (colors, ranges, fog order, particle cap 40, props 6-10, ring radii, confetti lists).
  - [x] 1.3 Create `stageTween.ts` (color/number lerps, preallocated temporaries) with `stageTween.test.ts`
    - _Requirements: 2.5, 8.2_
    - Note: Pure helpers lerp, clamp01, hexToRgb, rgbToHex, lerpRgb, lerpVec3 writing into caller-supplied outputs.

- [ ] 2. Themed stage
  - [x] 2.1 Create `ThemedStage.tsx`: lights and fog from the config and palette; replace the hard-coded lights in `GameCanvas`; make sure the Canvas is `alpha: true` with no scene background (decision D12)
    - _Requirements: 2.1-2.4, 2.7_
    - Note: ThemedStage.tsx renders ambient, hemisphere, key (the one shadow caster, 1024 map) and an always-present rim light plus fog, all from sceneConfig/palette.sceneFog; GameCanvas lights replaced. Canvas stays alpha:true with no scene background.
  - [x] 2.2 Expose a stage `tweenTo(progress)` (anime.js on a progress object, writing by ref; reduced-motion bypass). Until task 6.2 exists, drive it from a temporary `themeEpoch` subscription (mark it with a comment); task 6.2 replaces that subscription with `ThemeTransition`. The same temporary-subscription rule applies to the tile retint (3.1). The `EffectPlayer` texture swap (5.2) does not need it: it follows `sceneThemeId`, which already lags behind the UI theme
    - _Requirements: 2.5, 2.6_
    - Note: stageController.ts (begin(theme)/apply(t)/snapTo(theme), no allocation in apply, starts from current values so interruptions are smooth) is exposed through stageBridge.ts getStageController() for ThemeTransition. ThemedStage has a TEMPORARY themeEpoch subscription (marked with comments) that task 6.2 must delete. The tile retint (3.1) will need the same temporary rule.
  - [x] 2.3 Check: both themes look right; toggle several times; shadows still work; `npm run build`
    - _Requirements: 9.2_
    - Note: Owner approved. Dark tuned: ambient 0.45, hemisphere 0.5, key 1.25, fog 9-30. Light unchanged. Toggling 5 times quickly ends identical to a fresh load.

- [ ] 3. Board, frame and props
  - [x] 3.1 Create `tileTextures.ts` (planks, quilt, bath tile; generated once per theme, cached, disposed on cleanup) and update `TileGrid` to use palette colors and the shared map; keep tap feedback, sandbox placement and the Bonk-reach tint; add the ref-based retint
    - _Requirements: 3.1-3.4_
    - Note: tileTextures.ts (planks/quilt/bath, shared per kind, disposed on TileGrid unmount), stage/tileColors.ts (pure checker + reach tint, tested incl. the 1.15:1 and 1.3:1 contrast rules for both palettes). TileGrid now shows the tile/tileAlt checker, a grout slab under the tiles, and fades colors by ref on theme change (TEMPORARY themeEpoch subscription, marked; task 6.2 replaces it). Map and roughness swap when the fade starts. tiles.thickness from the config is not used yet (tile geometry unchanged). Sandbox reach tint logic is unchanged but was not re-checked visually.
  - [x] 3.2 Create `frameGeometry.ts` and `BoardFrame.tsx` (quilted border; tub rim with corner knobs); keep the camera margin
    - _Requirements: 3.5_
    - Note: frameGeometry.ts (pure, tested) + BoardFrame.tsx. Both frames are built; only the one for sceneThemeId is visible (the scale pop is added in 6.2). The frame is 0.18 wide so its outer edge stays at the camera margin (4.2 = 4 x 1.05); design's +0.25 would have cropped it. Dark (changed by D22 to an old toy fence: low rail, 112 instanced pointed pickets, corner posts with caps; frameStrips is now unused by dark). Light: white clearcoat rim, chrome-colored corner knobs (no env map, so metal is kept low). Light rim made whiter with an emissive boost. A wider frame would need a camera margin change (ask first).
  - [ ] 3.3 Create `propsLayout.ts` (pure) with `propsLayout.test.ts`, then `propBuilders.ts` and `Props.tsx` (6-10 props per theme, merged geometry, candle flicker via anime.js)
    - _Requirements: 3.6, 3.7_
  - [ ] 3.4 Check: board stays readable at 1366x768, 1024x768, 768x1024, 390x844 in both themes; note any size not checked
    - _Requirements: 3.1, 3.6_

- [ ] 4. Ambient particles
  - [ ] 4.1 Create `particleLayout.ts` (seeded, pure) with `particleLayout.test.ts`
    - _Requirements: 4.4_
  - [ ] 4.2 Create `AmbientParticles.tsx` and `particleMotion.ts` (single anime.js timeline driving an `InstancedMesh`, pause when hidden, none under reduced motion, cleanup)
    - _Requirements: 4.1-4.3, 4.5-4.7_
  - [ ] 4.3 Check: fireflies/wisps in dark and bubbles in light; none over tiles or badges; frame rate unaffected in a quick look
    - _Requirements: 4.5, 8.1_

- [ ] 5. Effect cues and confetti
  - [ ] 5.1 Create `cueStyle.ts` and `cueStyle.test.ts` (every label styled in both themes; text allow-list)
    - _Requirements: 5.2, 5.3_
  - [ ] 5.2 Create `labelTextures.ts` keyed by `(sceneThemeId, label)` and `(sceneThemeId, HAMMER)` (moving the label and hammer drawing out of `badgeTextures.ts`); update `EffectPlayer` to swap ring/label/hammer materials by ref when `sceneThemeId` changes, after `settleAll()` (design section 6; not on `themeEpoch`, so effect art changes together with the creatures); change pooled POP_OUT meshes to the themed puff/bubble look; confirm `effects.test.ts` still passes untouched
    - _Requirements: 5.1, 5.4-5.7_
  - [ ] 5.3 Check: play Peek, Bonk (hit and miss), Clone, Shell, Sleep, Slide in both themes; toggle themes during an effect
    - _Requirements: 5.6, 9.5_
  - [ ] 5.4 Create `confettiKinds.ts` with test; add kind classes to the CSS; update `Confetti.tsx` (themed pieces, count <= 70, transform/opacity only)
    - _Requirements: 6.1-6.5_

- [ ] 6. Combined transition
  - [ ] 6.1 Create `transitionPlan.ts` (pure phases and timings) with `transitionPlan.test.ts`
    - _Requirements: 7.1, 7.2, 7.5_
  - [ ] 6.2 Create `ThemeTransition.tsx` per design section 8 (token-guarded; settle effects, `createThemeSwap` shrink/grow, `setSceneThemeId` at the midpoint, stage tween, tile retint, frame/props pop swap, particle crossfade), mount it in `GameCanvas`, and **delete the standalone `useThemeSwap` hook from `CritterLayer`** so the two never run together
    - _Requirements: 7.1-7.4_
  - [ ] 6.3 Check: toggle mid-match, mid-effect and 10 times in 3 seconds; final state always correct; no stuck scale, intensity or particle layer
    - _Requirements: 7.4_

- [ ] 7. Performance and verification
  - [ ] 7.1 Add the dev-only `SceneStats` helper (`renderer.info` calls and triangles); record numbers for both themes against the budgets (60k triangles, 40 draw calls)
    - _Requirements: 3.8, 8.4_
  - [ ] 7.2 Record a frame-rate observation idle and during a switch, or state it was not measured
    - _Requirements: 8.1_
  - [ ] 7.3 Run `npm run build`, `npm run lint`, `npm test`; confirm `git diff --stat -- src/core` is empty
    - _Requirements: 9.1-9.4_
  - [ ] 7.4 Update `docs/assets-required.md` (board, props, particles, confetti sections) to describe the procedural scene and which parts can later be replaced by art
    - _Requirements: 9.5_
