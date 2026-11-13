# Design: Themed UI Restyle

## 1. Overview

Everything here lives in `src/ui/` and `src/index.css`. Components keep their behavior; this spec changes **presentation only**. The theme is read as CSS variables (most of the work) plus `themeId` from `themeStore` where markup differs (banner art, backdrop ornaments).

Principle: **one DOM, two skins.** Components render the same structure in both themes. A theme-specific ornament is either a CSS rule under `[data-theme="..."]` or a small component that takes `themeId`. This keeps accessibility, tab order and tests identical across themes.

```
src/ui/
  backdrop/
    ArenaBackdrop.tsx        themed CSS/SVG layers behind the canvas
    backdropConfig.ts        pure: star positions, bubble sizes, seeded layout
  banner/
    WinnerArt.tsx            4 inline SVG illustrations
  levelCopy.ts               theme-neutral level names/descriptions over the core text (section 10)
  Header.tsx Belt.tsx Slot.tsx ...   (existing; classes and markup tweaks only)
src/index.css                 split into sections; theme ornaments under [data-theme]
```

## 2. Typography

- Display font: **Fredoka** (rounded, free, OFL), installed with a pinned `@fontsource-variable/fredoka` exact version and imported in `main.tsx`. Variable font keeps it to one file. If the package or font is unavailable at implementation time, use **Nunito** in the same way (check availability before choosing; note the choice in the task).
- Body: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`.
- Scale (unchanged from `kid-friendly-ui-revamp` tokens): 16 / 18 / 22 / 28 / 36.
- `font-display: swap`; headline containers get `min-height` so the swap shifts < 4 px.

## 3. Shape language and elevation

| Token | Dark (Spooky Toybox) | Light (Bath Time) |
| --- | --- | --- |
| Border | 2 px `--color-border` at 70 % + inner 1 px highlight | 3 px `--color-ink` |
| Shadow | `0 0 0 1px rim`, `0 6px 18px` of `color-mix(ink, transparent)` glow, no black | `4px 4px 0` hard offset in ink |
| Card face | subtle quilted pattern (CSS `repeating-linear-gradient`, 4 % opacity) | subtle tile grid (2 %) |
| Primary button | amber glow ring pulse (slow, 2.4 s, off for reduced motion) | glossy highlight arc (`radial-gradient` at top-left) |
| Focus | 3 px `--color-focus` + 2 px offset | same |

Both share `--radius-*` tokens. The ornament rules sit in `index.css` under `[data-theme="spooky-dark"]` and `[data-theme="bath-light"]` selectors in a dedicated section ("Theme ornaments"), kept short so the base component rules stay theme-free.

## 4. Sticker glyphs (unchanged emoji, decision D13)

The owner supplies final sticker art later, so this spec does **not** draw sticker icons. Sticker names and tooltips also stay as in `src/core/stickers.ts`.

What it does do, so the emoji read well on both skins:
- Each glyph sits on a rounded plate (`--color-surface3` at the card/slot face, with a 2 px inner border). Dark: plate is a lighter indigo so the emoji keeps its own colors; light: plate is cream. The plate/surface pair is in `uiContrastPairs.ts` (3:1).
- Glyph size scales with the existing `--touch` and card tokens; do not change the emoji codepoints or how they are produced.
- The direction badge in the slot's corner keeps its position and stays above the glyph.

`docs/assets-required.md` gets a note in the final task: sticker art is owner-supplied and may have a dark and a light variant.
## 5. Arena backdrop

`ArenaBackdrop` is a `position:absolute; inset:0; pointer-events:none; z-index:0` element **under** the canvas. Decision D12 (confirmed): the R3F `<Canvas>` is created with `gl={{ alpha: true }}` and `scene.background = null`, so this layer shows **through** the canvas. Consequences: the sky, moon, stars and bubbles live here, not in Three.js; `themed-scene-fx` draws only fog (colored by `palette.sceneFog`, which is chosen to blend into the backdrop gradient) and does not tween a scene background. The backdrop's gradient uses `palette.sceneBackground` and `palette.canvas`, so the page edge and the canvas have no seam.

- **Dark:** vertical gradient (`#0F0C22` -> `#1B1538`), a crescent moon (SVG, top-right), ~24 stars (SVG circles at seeded positions from `backdropConfig`), 2-3 soft wisp shapes drifting very slowly.
- **Light:** gradient (`#BFE6FF` -> `#FFF8EA`), ~12 bubbles of varied size rising slowly, one sun-glow in a corner.
- Twinkle/drift via anime.js on the element refs (`animate(el, { opacity: [...], translateY: [...], loop: true, alternate: true, duration: rand })`), created in a `useEffect`, all handles cancelled on unmount and on theme change. Paused with `document.visibilityState === 'hidden'` and not created under reduced motion.
- Positions come from a **seeded** generator so server/client and tests are deterministic.
- Cost: < 40 DOM nodes per theme; animations use `transform`/`opacity` only.

## 6. Winner art

`WinnerArt` returns one of four SVGs by `(themeId, species)`, each a mother figure with two or three little ones, arms/wings up. Sized by container. The banner animates in with anime.js: `scale [0.6, 1.08, 1]`, `rotate [-4, 3, 0]` on a ref, plus a gentle loop bob (cancelled on unmount). Copy remains short and uses `speciesName`.

## 7. Accessibility details

- Contrast pairs for components are declared once in `uiContrastPairs.ts` and asserted by a test for both themes (extends foundation's test). It includes disabled text (3:1 is acceptable for disabled per WCAG, but we keep 3:1), placeholder, chip text on chip background, and text over the banner.
- `forced-colors: active`: components use real borders (not only shadows), and SVG icons use `currentColor` for outlines.
- `prefers-reduced-motion`: one `@media` block disables ornaments (glow pulse, twinkle, wisps, bubbles) and the JS effects check the same media query before creating animations.
- No information by color alone: next slot = ring + arrow chevron; selected = lifted + check; searching = pulsing outline + count; disabled = pattern/opacity + `aria-disabled`.

## 8. Manual checklist (run in both themes, both orientations)

1. Header: level, round, territory, lock chip, theme toggle fit at 390 px width.
2. Belt with 0, 3 and 6 stickers; selected slot; searching slot; next marker.
3. Toybox: all 8 cards, full-belt disabled state, long-press info bubble.
4. Slot popover: placement near edges, D-pad, Move left/right, Remove.
5. Drag a sticker: the ghost shows the emoji on its plate; trash zone visible.
6. Undo toast over the dock; Levels sheet; sandbox panel with species tabs named correctly.
7. Win and lose banners; reduced-motion on.
8. Keyboard-only tour (Tab, arrows, Enter, Escape).
9. High-contrast / forced colors quick look.

## 9. Risks

| Risk | Mitigation |
| --- | --- |
| Backdrop animation costs battery on iPad | transform/opacity only, ~40 nodes, paused when hidden, off for reduced motion |
| Fredoka package unavailable or too heavy | Fallback to Nunito or the system rounded stack; keep the font behind one CSS variable |
| Dark glow effects reduce contrast of text | Contrast test covers text on card faces including ornament base colors |

## 10. Level copy (requirement 8, decision D14)

`src/ui/levelCopy.ts` (pure, no React, one set for both themes):

```ts
type LevelCopy = { readonly name?: string; readonly description?: string };

// Key type = whatever id type src/core/presets.ts uses (read it first; do not guess).
const LEVEL_COPY: Record<PresetId, LevelCopy> = {
  L1: { name: 'Sleepyhead' },
  L2: { name: 'Copy Crowd', description: 'Lots of buddies! They multiply and bonk.' },
  L3: {},
  L4: { name: 'Sneaky Snoop', description: 'Sneaks around, bonks, then makes more buddies.' },
  // CUSTOM: only if the core preset has text; otherwise leave it out of the Record's key type
};

export const levelName = (id: PresetId): string => LEVEL_COPY[id].name ?? PRESETS[id].name;
export const levelDescription = (id: PresetId): string => LEVEL_COPY[id].description ?? PRESETS[id].description;
```

Components import these functions instead of reading `name` / `description` from the core presets directly. Tests (`levelCopy.test.ts`, node env): the record is exhaustive against the core preset ids (runtime check as well as the type); no override contains `blob`, `bunny`, `fox`, `spike`, `ghost`, `pumpkin`, `duck`, `crab` (case-insensitive); accessors never return an empty string; accessors fall back to the core text when no override exists.

Existing UI tests that assert the old names are updated in the same task.