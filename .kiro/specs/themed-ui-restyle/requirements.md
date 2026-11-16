# Requirements: Themed UI Restyle

> Spec 2 of 5. Depends on **theme-foundation** (palette variables, `themeStore`, species names). Independent of the 3D specs, so it can ship before them. Decisions D1-D17 are in the "Series context and decision log" at the top of `theme-foundation/requirements.md`; read that first.

## Introduction

theme-foundation recolors the existing UI. This spec gives the 2D overlay (`src/ui/`) a real **personality** in each theme, without changing behavior:

- **Spooky Toybox (dark):** moonlit indigo panels, soft glow on focus and on the "next" slot, rounded "storybook" type, stitched/quilted card borders, tiny stars and a moon in the arena backdrop.
- **Bath Time (light):** warm cream and sky panels, soap-bubble highlights, thick friendly outlines, rubber-toy sheen on buttons, tile-pattern backdrop.

Both keep the touch-first rules of `kid-friendly-ui-revamp` (64 px targets on coarse pointers, one tap per decision, no confirm dialogs, Undo toast).

Included:
- Typography, shape language, elevation and focus styling per theme.
- Restyled header, belt, slots, toybox cards, slot popover and D-pad, controls, level button and sheet, undo toast, nudge bubble, winner banner, sandbox panel.
- Sticker art stays as the current emoji placeholders (decision D13): the owner supplies final sticker art later (see docs/assets-required.md). This spec only makes the emoji read well on themed surfaces.
- Themed backdrop behind the arena canvas.
- Themed win banner (a cheering mother ghost or mama duck).
- A visual regression checklist and an accessibility pass.

Out of scope: 3D models and lighting (themed-critters, themed-scene-fx), sounds (themed-audio), any change to gameplay, belts or the store contract beyond reading the theme.

Constraints: strict TypeScript, no `any`; `src/core` untouched; no reactive state bound to anime.js-animated transforms; no new network dependencies at runtime (fonts and icons are bundled).

## Glossary

- **Chrome**: the non-game parts of the UI (panels, buttons, banners).
- **Sticker glyph**: the picture on a sticker card or belt slot. Today it is the emoji stored in `src/core/stickers.ts`; it stays that way.
- **Backdrop**: the decorative layer behind and around the 3D canvas.

## Requirements

### Requirement 1: Typography and shape language

**User Story:** As a young player, I want big friendly letters and shapes, and as an older player I don't want it to feel babyish.

#### Acceptance Criteria

1. THE app SHALL use one bundled rounded display font for headings and short labels and the system UI font stack for body text. Fonts SHALL be installed from a pinned `@fontsource/*` package (exact version) and loaded locally; there SHALL be no request to a font CDN.
2. THE display font SHALL be the same in both themes; the themes differ in color, ornament and decoration, not in layout.
3. WHEN a font fails to load, THE UI SHALL fall back to the system stack with no layout shift larger than 4 px on the header height.
4. Minimum text size SHALL be 16 px; labels on cards SHALL be at least 14 px; the zero-text rule for a 5-year-old still holds: no information is conveyed by text alone where an icon can carry it.
5. Corner radius, border width and shadow geometry SHALL stay in shared tokens; only their colors and ornaments vary by theme.

### Requirement 2: Themed surfaces and components

**User Story:** As a player, I want every panel and button to look like it belongs to the world I'm in.

#### Acceptance Criteria

1. THE header, dock panel, belt, slots, toybox cards, slot popover, D-pad, controls, level button, levels sheet, undo toast, nudge bubble, territory bar, lock chip, sandbox panel and winner banner SHALL each render correctly in both themes.
2. Dark surfaces SHALL have a soft inner glow or rim light instead of hard black drop shadows; light surfaces SHALL have crisp offset shadows and a glossy highlight on primary buttons.
3. THE primary Play button SHALL be the most prominent element in both themes (largest, `--color-go`, with the themed ornament: pumpkin-glow ring in dark, bubble sheen in light).
4. THE "next slot" marker, "selected / lifted" state and "searching" state SHALL be distinguishable without color (outline, shape, icon or motion), per `kid-friendly-ui-revamp` requirement 8.4.
5. Pressed, hover (fine pointers only), focus-visible and disabled states SHALL be defined for every interactive component in both themes.
6. NO component SHALL contain a hard-coded color; all colors come from `var(--color-*)` (enforced by the foundation contract test).

### Requirement 3: Sticker art stays as emoji (decision D13)

**User Story:** As the owner, I will supply the final sticker art later, so the game must keep working with the emoji placeholders now.

#### Acceptance Criteria

1. THE sticker glyphs (cards, belt slots, slot popover, drag ghost, nudge) SHALL keep using the emoji from `src/core/stickers.ts`; no new sticker icons are drawn in this spec.
2. Sticker **names and tooltips SHALL stay exactly as in `src/core`** ("Frog Peek", "Mega Bonk", "Hidey Shell" ...) in both themes, and so do the accessible names ("Add Frog Peek").
3. Each sticker glyph SHALL sit on a themed backing (a rounded plate in the card or slot face color) so that the emoji stays readable on both dark and light surfaces; the plate color pair SHALL pass the 3:1 contrast check against the surrounding surface.
4. THE direction badge in the slot corner SHALL stay visible next to the emoji in both themes.
5. `docs/assets-required.md` SHALL state that final sticker art is owner-supplied and MAY have a dark and a light variant; the final task updates it (no code seam is added now; replacing the emoji later is a separate task).
### Requirement 4: Themed backdrop and layout dressing

**User Story:** As a player, I want the area around the board to feel like a place.

#### Acceptance Criteria

1. THE arena container SHALL show a themed CSS backdrop that is visible **through the 3D canvas**: the Canvas is created transparent (`alpha: true`) and the scene draws no opaque background (decision D12, confirmed). Dark = starry gradient sky with a moon and faint drifting wisps; light = sky-to-cream gradient with soft bubbles.
2. THE backdrop SHALL be pure CSS/SVG (no images to download) and SHALL not intercept pointer events.
3. Decorative motion (twinkle, drift) SHALL be driven by anime.js on element refs or by CSS keyframes, SHALL pause under `prefers-reduced-motion`, and SHALL pause when the tab is hidden.
4. THE backdrop SHALL NOT reduce contrast of any text or control below the foundation thresholds.
5. THE layout (grid areas, breakpoints, dock position) from `kid-friendly-ui-revamp` SHALL be unchanged at 1366x768, 1024x768, 768x1024 and 390x844.

### Requirement 5: Themed win banner and feedback

**User Story:** As a player, I want winning to feel like a party in my world.

#### Acceptance Criteria

1. THE winner banner SHALL show a themed illustration for the winner: mother ghost (dark/PLAYER), mother jack-o'-lantern (dark/ENEMY), mama duck (light/PLAYER), mama crab (light/ENEMY), as inline SVG.
2. THE banner SHALL animate in with anime.js on refs (pop and wobble); no animation under reduced motion.
3. THE undo toast, nudge bubble and "not enough room" notice SHALL use the themed surfaces and keep `role="status"` and their existing timing.
4. THE banner copy and aria labels SHALL use the theme's species names.
5. THE confetti shape change is handled in themed-scene-fx; this spec only supplies the banner.

### Requirement 6: Accessibility and contrast pass

**User Story:** As a player with different needs, I want the themes to remain usable.

#### Acceptance Criteria

1. TEXT and component contrast SHALL meet WCAG 2.2 AA (4.5:1 text, 3:1 UI) in both themes for every state (default, pressed, disabled, focus) of every component class; a test SHALL assert the declared token pairs, and a manual check SHALL cover the rest.
2. NO state SHALL be conveyed by color alone (shape, icon, outline or pattern also present).
3. FOCUS order, roving tabindex on the D-pad and keyboard operation from `kid-friendly-ui-revamp` SHALL be preserved.
4. `forced-colors: active` SHALL leave all controls usable (borders retained via `forced-color-adjust` defaults).
5. `prefers-reduced-motion: reduce` SHALL disable all decorative and ornamental animation.

### Requirement 7: Quality gates

#### Acceptance Criteria

1. `src/core/` SHALL be unchanged; the store contract SHALL be unchanged except for reading `themeId`.
2. `npm run build`, `npm run lint` and `npm test` SHALL pass.
3. NEW pure modules (backdrop config, level copy) SHALL have tests in the node environment.
4. A manual checklist (design.md section 8) SHALL be run in both themes and both orientations; any size not checked SHALL be listed.

### Requirement 8: Theme-neutral level text

**User Story:** As a player, I want level names that make sense whether I am playing with ghosts and pumpkins or ducks and crabs.

**Why this exists:** the level opponents live in `src/core/presets.ts` as "Sleepy Blob", "Bunny Swarm", "Lil' Bonker" and "Sneaky Fox" (with descriptions that mention bunnies and foxes). Those animals appear in neither theme, and `src/core/` must not be edited, so the UI overrides the level text. The owner chose a **middle ground** (decision D14): ONE set of names that works in both themes, not a set per theme. Sticker text is not touched (requirement 3).

#### Acceptance Criteria

1. A pure module `src/ui/levelCopy.ts` SHALL export `levelName(id)` and `levelDescription(id)`.
2. EACH accessor SHALL return the override when one exists and otherwise the original text from `src/core/presets.ts`, so a missing override never shows an empty string.
3. EVERY place in `src/ui/` and `src/store/` that displays a level or opponent name or description from the core presets (LevelButton, LevelsSheet, Dock hints, sandbox panel, winner banner and aria-labels) SHALL use these accessors.
4. THE override table SHALL be an exhaustive `Record` keyed by every preset id in `src/core/presets.ts` that has text, checked by a test, so a new preset fails the build until it is covered.
5. THE override text SHALL NOT mention animals or things from either theme (no blob, bunny, fox, spike, ghost, pumpkin, duck, crab) and SHALL keep the original meaning and reading level.
6. Level text SHALL NOT change when the theme changes.

Approved text (decision D14; `undefined` means "keep the core text"):

| Level | Core name | New name | Core description | New description |
| --- | --- | --- | --- | --- |
| L1 | Sleepy Blob | Sleepyhead | Sleepy and shy. It forgot its hammer! | (core) |
| L2 | Bunny Swarm | Copy Crowd | Lots of bunnies! They multiply and bonk. | Lots of buddies! They multiply and bonk. |
| L3 | Lil' Bonker | (core) | Tiny and tricky! | (core) |
| L4 | Sneaky Fox | Sneaky Snoop | Sneaks around, bonks, then makes more foxes. | Sneaks around, bonks, then makes more buddies. |

## Open questions (ask the owner; do not assume)

1. **"Critter" wording.** The word Critter ("Critter Size: 3 Tiles", tooltips) is generic and still fits ghosts, pumpkins, ducks and crabs. Default: keep it. Ask only if the owner raises it.
2. **Winner banner art.** Requirement 5.1 specifies four small inline-SVG illustrations (mother figure with little ones). If the owner prefers to supply this art too, drop 5.1 and show a themed colored badge instead; ask when task 4.3 starts.
3. **Font.** Fredoka is the first choice and Nunito the fallback (decision D8). If neither can be installed (package not found or blocked), stop and ask rather than picking a third font.
4. **Header crowding (decision D16).** If the header overflows at 390 px, the theme and sound toggles move into a small menu; this is already approved, so just do it, and mention it in the task notes.5. **Sticker family colors on slots and cards (found during theme-foundation task 3; the owner said to decide it in this spec).** `.slot` and `.sticker-card` set their fill from `--cat` (see/hit/move/make/protect), but `.nb-button` is declared later in `src/index.css` with the same specificity and sets a plain `--color-surface` fill, so the family colors never showed, even before theming. Belt slots and Toybox cards are therefore uniform surface color today. Ask the owner which to build: (a) real pastel fills with dark text (use the existing `--on-bright` variable for the text), or (b) uniform surface fill with the family color as a stripe or border (fits the dark theme). Until decided, text on slots and cards must stay `--color-ink`; do not use `--on-bright` there.
