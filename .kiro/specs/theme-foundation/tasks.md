# Implementation Plan: Theme Foundation

Order keeps the app compiling and playable after each step: pure data and tests first, then the store, then applying to the DOM, then migrating the stylesheet, then the toggle, then names. Pure modules are tested with Vitest (node environment). Components are checked with `npm run build`, `npm run lint`, `npm test` and by running the game. Never edit `src/core/`.

- [ ] 1. Pure theme modules
  - [x] 1.1 Create `src/ui/theme/contrast.ts` (`relativeLuminance`, `contrastRatio`) with `contrast.test.ts`
    - _Requirements: 7.1, 8.3_
  - [x] 1.2 Create `src/ui/theme/themes.ts` and `palettes.ts` (types from design section 2, both palettes from section 3, `speciesName`, empty `scene`/`audio` config types) with `themes.test.ts`
    - _Requirements: 1.1-1.6, 7.2, 7.3_
  - [x] 1.3 Add `palettes.contrast.test.ts` asserting the declared foreground/background pairs for both themes; tune hex values until it passes
    - _Requirements: 7.1, 7.4_
  - [x] 1.4 Create `cssVars.ts` (`paletteToCssVars`, camel-to-kebab) with `cssVars.test.ts`
    - _Requirements: 3.2_
  - [x] 1.5 Create `src/store/keyValueStorage.ts` (`KeyValueStore`, `createSafeStorage`, never throws; shared later by the sound settings), `resolveTheme.ts` and `themeStorage.ts` with tests
    - _Requirements: 2.2-2.6_

- [ ] 2. Store and DOM application
  - [x] 2.1 Create `src/store/themeStore.ts` (`themeId`, `themeEpoch`, `setTheme`, `toggleTheme`, `getTheme`, `getPalette`) with `themeStore.test.ts` incl. "game store untouched"
    - _Requirements: 2.1, 2.7, 2.8, 5.3_
  - [x] 2.2 Create `applyTheme.ts` (`applyThemeToDocument`, `switchTheme` with the `theme-fading` class, single timer, `visibilitychange` cleanup, reduced-motion bypass) and `initTheme()` that resolves the initial theme, applies it, then subscribes the store to apply + persist
    - _Requirements: 3.1, 3.3, 3.5, 5.1, 5.2, 5.5_
  - [x] 2.3 Call `initTheme()` in `main.tsx` before `render`; add `theme-color` and `color-scheme` metas to `index.html`
    - _Requirements: 3.1, 3.5_
  - [x] 2.4 Check: `npm run build`; open the game, in devtools confirm `data-theme` and the CSS variables exist on `<html>`
    - _Requirements: 3.1, 8.2_

- [ ] 3. Stylesheet migration
  - [x] 3.1 Replace palette-related colors in `src/index.css` with `var(--color-*)` (keep a light fallback `:root` block); convert colored shadows to `color-mix` on `--color-ink`
    - _Requirements: 3.4_
  - [x] 3.2 Make `COLORS` in `src/ui/tokens.ts` a view over `getPalette()`; update scene readers (`TileGrid`, `badgeTextures`, `EffectPlayer`, `CritterSegment`) to call it at use time, not at module load
    - _Requirements: 3.6_
  - [x] 3.3 Extend `styleContract.test.ts` (design section 7, item 8) and fix every violation it finds
    - _Requirements: 3.4, 3.7_
  - [x] 3.4 Check: both themes run through the app by calling `setTheme` from the console; nothing is unreadable (note anything left for themed-ui-restyle)
    - _Requirements: 8.5_

- [ ] 4. Toggle and transition
  - [x] 4.1 Create `ThemeToggle.tsx` (switch semantics, Phosphor Sun/Moon, anime.js spin on the icon ref, cancel on unmount/repeat, reduced-motion bypass) and place it in `Header` in both orientations with reserved space
    - _Requirements: 4.1-4.7_
  - [x] 4.2 Add the `theme-fading` CSS (excludes `canvas`); manual check: 10 rapid toggles in 3 s leave a clean final state and no stuck class
    - _Requirements: 5.1, 5.5_
  - [x] 4.3 Check with the OS "reduce motion" setting on: toggle is instant, icon does not spin
    - _Requirements: 4.5, 5.2_

- [ ] 5. Theme-aware names
  - [x] 5.1 Find every use of `SPECIES_NAMES`, "Blue Blobs", "Orange Spikes", "Blobs", "Spikes" in `src/ui/` and `src/store/`; replace with `speciesName(themeId, species)` (read the id with a primitive selector); remove `SPECIES_NAMES`
    - _Requirements: 6.1-6.3_
  - [x] 5.2 Update tests that asserted the old names; add a test that scans `src/ui` and `src/store` sources (non-test) for the retired names and fails if found
    - _Requirements: 6.4_

- [ ] 6. Verification
  - [x] 6.1 Run `npm run build`, `npm run lint`, `npm test`; confirm `git diff --stat -- src/core` is empty
    - _Requirements: 8.1-8.4_
  - [ ] 6.2 Play one full match in each theme and toggle mid-match; confirm the match, belts, selection and undo are unchanged by the switch. List any device or size not checked
    - _Requirements: 2.8, 8.5_
  - [ ] 6.3 Record a frame-rate observation during the switch, or state it was not measured
    - _Requirements: 5.4_
