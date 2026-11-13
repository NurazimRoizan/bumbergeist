# Design: Theme Foundation

## 1. Overview

A theme is **data** (a typed object), not a stylesheet fork. One module defines both themes; one store holds the choice; one function applies the palette to the DOM as CSS variables; non-React code (Three.js scene, audio) reads the active theme from the store and subscribes outside React. `src/core/` is untouched.

```
src/
  ui/theme/
    themes.ts            pure: ThemeId, ThemeDefinition, THEMES, speciesName
    palettes.ts          pure: SPOOKY_DARK, BATH_LIGHT (palette values)
    cssVars.ts           pure: paletteToCssVars(palette) -> Record<`--color-...`, string>
    contrast.ts          pure: relativeLuminance, contrastRatio
    resolveTheme.ts      pure: resolveInitialTheme({ saved }) -> saved theme or 'spooky-dark' (decision D11; system setting is never read)
    themeStorage.ts      pure: loadTheme/saveTheme over an injectable KeyValueStore
    applyTheme.ts        DOM: applyThemeToDocument(theme, root, meta) (small, no React)
    ThemeToggle.tsx      component
  store/
    keyValueStorage.ts   pure: KeyValueStore interface + createSafeStorage(raw) that never throws
                         (shared by the theme store and, later, the sound settings in src/audio)
    themeStore.ts        Zustand: themeId, themeEpoch, setTheme, toggleTheme
  ui/tokens.ts           COLORS becomes a view over getPalette(); SPECIES_NAMES removed
  main.tsx               apply initial theme before render
  index.css              colors become var(--color-*)
```

The `structure` rule lists `core/ store/ scene/ ui/`; `ui/theme/` stays inside `ui/` and the store inside `store/`, so no new top-level folder is introduced. `scene/` imports from `ui/tokens` already, so it may import `ui/theme/themes` the same way.

## 2. Types

```ts
export type ThemeId = 'spooky-dark' | 'bath-light';
export type ThemeMode = 'dark' | 'light';
export type SpeciesKey = 'PLAYER' | 'ENEMY';

export interface Palette {
  // page and surfaces
  canvas: string; surface: string; surface2: string; surface3: string;
  ink: string; inkSoft: string; border: string; focus: string;
  // accents
  go: string; danger: string; peek: string; lock: string;
  // species
  player: string; playerBody: string; playerAccent: string;
  enemy: string; enemyBody: string; enemyAccent: string;
  // board and scene
  tile: string; tileAlt: string; grout: string; reachPlayer: string; reachEnemy: string;
  sceneBackground: string; sceneFog: string;
  // sticker families (kept from today's CATEGORY_COLORS)
  catSee: string; catHit: string; catMove: string; catMake: string; catProtect: string;
}

export interface SpeciesDisplay {
  readonly name: string;        // "Ghosts"
  readonly singular: string;    // "ghost"
  readonly mother: string;      // "mother ghost" (screen readers, captions)
  readonly child: string;       // "little ghost"
}

export interface ThemeDefinition {
  readonly id: ThemeId;
  readonly mode: ThemeMode;
  readonly label: string;       // "Spooky night" / "Bath time"
  readonly palette: Palette;
  readonly species: Record<SpeciesKey, SpeciesDisplay>;
  readonly scene: SceneThemeConfig;   // defined empty here, filled by themed-scene-fx
  readonly audio: AudioThemeConfig;   // defined empty here, filled by themed-audio
}
```

`SceneThemeConfig` and `AudioThemeConfig` start as `Record<string, never>`-like placeholders (`{}` typed interfaces) that later specs extend. Adding a required field there later is a compile error in both themes, which is the point.

## 3. Palettes

All values are proposals to tune in the browser; the contrast test (section 7) is the gate, not the hex values. Tile and grout values were tuned in task 1.3 so the checker meets the scene-fx thresholds (tiles 1.15:1 apart, 1.3:1 from grout). The light board was made deep pool blue (decision D18) because yellow and coral on pale tiles were too faint; extra tests keep creatures visible on both boards.

| Key | spooky-dark | bath-light |
| --- | --- | --- |
| canvas | `#15112B` (deep indigo) | `#FFF8EA` (warm cream) |
| surface | `#221A42` | `#FFFFFF` |
| surface2 | `#2D2354` | `#FDEFD3` |
| surface3 | `#3A2E68` | `#E6F4FF` |
| ink | `#F4EEFF` | `#1F2A44` |
| inkSoft | `#B9AEE0` | `#4A5778` |
| border | `#7C6BD6` | `#1F2A44` |
| focus | `#FFD166` | `#0B6BCB` |
| go | `#7CF5B0` | `#2BC17A` |
| danger | `#FF6B8A` | `#E5484D` |
| peek | `#FFE066` | `#FFD43B` |
| lock | `#FF5C93` | `#E5336B` |
| player (ghost / duck head) | `#D6F3FF` | `#FFD43B` |
| playerBody | `#9ED8F5` | `#FFC107` |
| playerAccent | `#FFB3D1` (blush) | `#FF8A00` (beak) |
| enemy (pumpkin / crab head) | `#FF8A1F` | `#FF6B57` |
| enemyBody | `#E8650A` | `#E5483A` |
| enemyAccent | `#7BD389` (stem) | `#FFD9C9` (claw tips) |
| tile / tileAlt | `#2C2354` / `#3C3072` | `#0E3A5C` / `#164B72` (deep pool blue, D18) |
| grout | `#120E28` | `#2E78A6` |
| reachPlayer / reachEnemy | `#3B5C8C` / `#7A3D2A` | `#1F7AB0` / `#8A3F5E` |
| sceneBackground / sceneFog | `#0F0C22` / `#1B1538` | `#BFE6FF` / `#E3F4FF` |

Open design point (flagged to the product owner): a classic yellow rubber duck against a coral-red crab has a smaller hue gap than blue vs orange did. The owner confirmed the **duck stays yellow** (decision D4). Species must therefore stay distinguishable by silhouette and face too (requirement 7.2); themed-critters verifies it with a grayscale screenshot check. If that check fails, fix it with shape, accessories or luminance (for example a darker crab body or a lighter duck), never by recoloring the duck, and show the owner before changing hues.

## 4. Store

```ts
interface ThemeState {
  themeId: ThemeId;
  themeEpoch: number;            // +1 on every real change
  setTheme(id: ThemeId): void;
  toggleTheme(): void;
}
```

- `setTheme` ignores the call when `id === themeId`.
- Side effects live in a `subscribe` wired once in `main.tsx` (`initTheme()`), not inside the store reducer: `applyThemeToDocument`, `storage.save`. This keeps the store pure and testable.
- No `matchMedia` color-scheme listener or read exists (requirement 2.7, decision D11): the default is dark unless the player saved a choice.
- **Scene theme vs UI theme.** `themeId` changes instantly and drives the 2D UI. The 3D scene follows a *lagging copy*, `sceneThemeId`, owned by the scene (a tiny Zustand store at `src/scene/sceneThemeStore.ts`, created in themed-critters). It is updated by the scene's transition at the midpoint of the switch so old models can shrink before the new ones appear. The foundation does not create it; it only guarantees `themeEpoch` and `themeId` are available to subscribe to.
- Components read `useThemeStore((s) => s.themeId)` (primitive selector, as elsewhere). Non-React code reads `useThemeStore.getState()` and `useThemeStore.subscribe(...)`, which is the same pattern `TileGrid` / `EffectPlayer` already use with the game store.
- Helper: `getTheme(): ThemeDefinition` and `getPalette(): Palette` read the current theme synchronously for scene code.

## 5. Applying the theme

`paletteToCssVars(palette)` maps `playerBody` -> `--color-player-body`, etc. (camelCase to kebab-case). `applyThemeToDocument(theme, root = document.documentElement)`:

1. `root.dataset.theme = theme.id` and `root.style.colorScheme = theme.mode`.
2. For each entry, `root.style.setProperty(name, value)`.
3. Update `<meta name="theme-color">` content to `palette.canvas` (create it if absent).

`main.tsx` calls `initTheme()` before `createRoot(...).render(...)`, so the first paint has the right variables (no flash). `index.html` gets a `<meta name="theme-color">` and `<meta name="color-scheme" content="dark light">`.

`index.css` keeps today's variable names where possible; the old `:root` color block becomes the fallback for the light theme (so a failure of `initTheme` still renders), and every other color is `var(--color-*)`. Non-color tokens (radius, motion, type scale, shadows' geometry) stay in CSS. Shadows that include a color use `color-mix(in srgb, var(--color-ink) 35%, transparent)` so they follow the theme.

### Transition

```ts
export function switchTheme(next: ThemeId): void   // in applyTheme.ts
```

- If not reduced-motion: add class `theme-fading` to `<html>`, apply the new variables, remove the class after 320 ms. Keep the timer id in module scope and clear it before starting another, so rapid toggles never stack (req 5.5).
- CSS: `html.theme-fading, html.theme-fading * { transition: background-color .3s ease, color .3s ease, border-color .3s ease, fill .3s ease, stroke .3s ease !important; }`. It excludes `canvas`.
- The 3D scene reacts through `themeStore.subscribe` (themed-scene-fx owns that part).

## 6. Toggle component

```
ThemeToggle
  <button type="button" role="switch" aria-checked={isDark} aria-label="Dark mode" class="theme-toggle">
    <span ref={iconRef} class="theme-toggle__icon">{isDark ? <Sun/> : <Moon/>}</span>
  </button>
```

- Icons from `@phosphor-icons/react` (already a dependency, pinned `2.1.10`): `SunIcon`, `MoonStarsIcon`.
- anime.js on `iconRef.current` (a DOM element, not a React-bound transform): `animate(el, { rotate: [0, 360], scale: [1, 0.6, 1], duration: 350, ease: 'outBack' })`. The icon glyph swaps instantly from the store change (a normal React re-render); the animation only spins and pulses the wrapping span, so React never touches the animated transform. Under reduced motion, skip `animate`.
- The animation handle is cancelled on unmount and replaced on repeat taps.
- Placement: right end of `Header` in portrait and landscape; the header reserves a fixed `--touch` square for it so the layout does not shift.
- Focus ring: `outline: 3px solid var(--color-focus); outline-offset: 2px`.

## 7. Contrast and contracts (tests)

All run in Vitest's node environment.

1. `contrast.test.ts`: `contrastRatio('#000000','#ffffff') === 21`, known mid pairs, symmetric.
2. `themes.test.ts`: both themes exist; palettes have the same keys (type + runtime); `speciesName` returns the four expected names; player/enemy head luminance ratio >= 1.5 in both themes.
3. `palettes.contrast.test.ts`: a table of declared pairs `[fg, bg, minRatio]` per theme (ink/canvas, ink/surface, ink/surface2, inkSoft/surface, border/surface (3:1), focus/canvas (3:1), go/ink-on-go pair, etc.) asserted for both themes.
4. `resolveTheme.test.ts`: saved valid theme wins; invalid or missing saved -> `spooky-dark`; there is no system-preference input.
5. `themeStorage.test.ts`: round-trip with an in-memory store; a store that throws on get or set does not throw out of the wrapper.
6. `cssVars.test.ts`: key mapping, every palette key produces exactly one variable, names are unique.
7. `themeStore.test.ts`: toggle flips and increments the epoch; `setTheme` same id is a no-op; match state in `useGameStore` is not modified (spy on its `setState`).
8. `styleContract.test.ts` (extend the existing one): parse `src/index.css`, collect `var(--color-*)` names; assert each is produced by `paletteToCssVars`, and that every produced name appears in the CSS at least once; assert no raw hex color remains outside the fallback `:root` block and allowed exceptions (listed in the test).

## 8. Risks

| Risk | Mitigation |
| --- | --- |
| Hard-coded hex colors hide in component CSS | Contract test 8 fails on any raw hex outside the allow-list |
| Scene colors cached at module load do not follow the toggle | `getPalette()` is called at use time; `TileGrid` / `badgeTextures` are updated in later specs and listed in their tasks |
| `localStorage` blocked (Safari private mode) | Wrapped, tested, never throws |
| Transition class sticks if tab is hidden mid-switch | Timer is cleared on every call; a `visibilitychange` handler removes the class |
| Palette needs tuning on a real iPad screen | Hex values are data; only the tests gate them |

## 9. Out of scope notes for later specs

- themed-ui-restyle uses these variables and adds component-level styling.
- themed-critters, themed-scene-fx and themed-audio each extend `SceneThemeConfig` / `AudioThemeConfig` and subscribe to `themeEpoch`.
