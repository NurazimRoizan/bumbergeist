# Requirements: Theme Foundation (Spooky Dark / Bath-Time Light)

> Spec 1 of 5 in the theming series. Build order: **theme-foundation** -> themed-ui-restyle and themed-critters (independent of each other, either order) -> themed-scene-fx (needs themed-critters) -> themed-audio. Every later spec depends on this one. This spec ships no new art; it ships the machinery and a working toggle that already recolors the whole game.
>
> **Read the "Series context and decision log" below before touching any of the five specs.** It is the single place that records what the product owner decided, so a new session does not have to guess.

## Series context and decision log

The five specs are `theme-foundation`, `themed-ui-restyle`, `themed-critters`, `themed-scene-fx`, `themed-audio` (all under `.kiro/specs/`). They came from a brainstorming session; these are the decisions, grouped by who made them.

### Confirmed by the product owner

| # | Decision |
| --- | --- |
| D1 | **Concept:** a "Haunted Toybox" world. Mood is **cute and cozy, never scary**. |
| D2 | **Two modes with a toggle.** Dark mode = **Spooky Toybox** (Halloween / ghost / jack-o'-lantern). Light mode = **Bath Time**, which is *not spooky at all*. Dark mode is the primary design; the toggle switches to light. |
| D3 | **Characters.** Spooky: PLAYER = ghosts, ENEMY = jack-o'-lanterns. Bath: PLAYER = rubber ducks, ENEMY = crabs. In each Critter the **first segment (the head) is a "mother" that is clearly bigger than the body segments ("tails" / little ones) that follow it.** |
| D4 | **The rubber duck stays classic yellow** (explicitly confirmed). Crabs are coral/red-orange. Species must still differ by silhouette and face, not hue alone. There is no blue-duck fallback; if a check fails, change shape/accessories/luminance and ask the owner. |
| D5 | **Tech:** Three.js through React Three Fiber, plus anime.js for animation. Models are built in code (procedural geometry); no model files. |
| D6 | **Scope is full:** 2D UI, 3D scene, effects, confetti and audio. It is split into five specs because it is large. |
| D7 | **Audio lives in a new `src/audio/` folder.** The `structure` steering rule is updated to say so. |
| D8 | **Font:** a bundled rounded display font from a pinned `@fontsource` package (Fredoka, Nunito as fallback). No CDN. |
| D9 | **Audience:** mainly young children (a 5-year-old is the design target), widening to older players if needed. So: friendly but not babyish, and WCAG AA contrast in both themes. |
| D10 | **Unchanged rules:** `src/core/` is never edited; project rules in `.kiro/steering/` (tech, structure, product, references) still apply, including: anime.js owns animated transforms, no setState in `useFrame`, no `any`. |

### Also confirmed by the product owner (second round, after the specs were proofread)

| # | Decision |
| --- | --- |
| D11 | **Default theme is dark.** The game starts in dark mode unless the player has a saved choice. It does **not** follow the system color scheme. |
| D12 | **Transparent canvas + CSS backdrop.** The R3F canvas is transparent (`alpha: true`, which is also R3F's default) and a CSS `ArenaBackdrop` provides the sky behind it; Three.js draws no opaque background. Checked against common practice: R3F maintainers describe an alpha canvas with a CSS background as the easiest and fastest approach, and it is a standard pattern for UI-heavy web games with a fixed camera. Known caveats, which the specs honor: post-processing passes (bloom, depth of field) handle transparency badly, so **no post-processing is used**; fog color must be chosen to blend into the backdrop gradient. If post-processing is ever added, revisit this decision and ask the owner. |
| D13 | **Sticker art stays as the current emoji placeholders**; final sticker art is supplied by the owner later (`docs/assets-required.md`). Sticker names and tooltips stay as in `src/core`. Only plates/backing are styled. |
| D14 | **Level names are theme-neutral:** one set of names that makes sense in both themes (Sleepyhead, Copy Crowd, Lil' Bonker, Sneaky Snoop), applied through a UI-level override because `src/core` cannot be edited. |
| D15 | **New label word `BOO!`** is allowed (dark-mode BONK label; light mode keeps `BONK!`). |
| D16 | **Header crowding:** if the header overflows on narrow screens, the theme and sound toggles move into a small menu. |
| D17 | (Superseded by D35.) **Ambient music is off by default** (opt-in); sound effects are on after the first tap. |
| D18 | **Light-mode board is deep pool blue** (tiles #0E3A5C / #164B72, grout #2E78A6), not pale tiles. A yellow duck measured only 1.1-1.3:1 on pale tiles and the coral crab 2.2-2.6:1; on deep blue the duck is 6.5-8.3:1 and the crab 3.3-4.2:1. The page/UI around the board stays warm cream. Tests in palettes.contrast.test.ts keep heads at 3:1 and bodies at 2:1 against both tile colors. |
| D19 | **Sticker family colors are pastel fills.** Belt slots and Toybox cards use the family color (see/hit/move/make/protect) as the fill, with dark text (--on-bright). The stylesheet ordering bug that hid these colors is fixed with .nb-button.slot--* / .nb-button.sticker-card--* selectors. Decided by the owner during themed-ui-restyle task 2.2. |
| D20 | **No plates behind sticker emoji.** The owner tried the rounded plate (themed-ui-restyle task 3.1) and preferred the emoji directly on the slot or card; it read as a box inside a box. Requirement 3.3 and design section 4 of themed-ui-restyle are superseded: the emoji sit straight on the pastel (light) or dark (dark) fill, at the original sizes. |
| D21 | **The crab joint is a row of three opaque sea stones**, not translucent bubbles (themed-critters requirement 2.1 and design section 3.4 are superseded). The bubbles were hard to see on the deep blue tiles. Decided by the owner during themed-critters task 3.4. |

### Pending proposals

None. Every earlier proposal (P1-P6) was decided in the second round and is recorded above (P1 = D11, P2 = D12, P3 = D13 and D14, P4 = D15, P5 = D17, P6 = D16). If a spec still says "P1".."P6" or "pending owner confirmation", treat it as confirmed per this table and clean the wording up.
### How to use this log
- If a spec and this log disagree, this log wins; fix the spec.
- If you find new open points, add them to the spec's "Open questions" section and ask the owner; when answered, record the answer here as a new D-number.
- If you hit a decision that none of the five specs or this log covers, **stop and ask the owner**. Do not invent an answer.

## Introduction

The game currently has one look (bright neobrutalist, with a few unused dark tokens). This spec introduces **two complete themes** and the infrastructure to switch between them:

| | Dark mode: **Spooky Toybox** | Light mode: **Bath Time** |
| --- | --- | --- |
| Mood | Cute, cozy Halloween at night; never scary | Sunny, soapy, playful; not spooky at all |
| Player species | Mother ghost leading little ghosts ("Ghosts") | Mama rubber duck leading ducklings ("Ducks") |
| Enemy species | Mother jack-o'-lantern leading little jack-o'-lanterns ("Pumpkins") | Mama crab leading baby crabs ("Crabs") |

The engine still calls the species `PLAYER` and `ENEMY`; the theme only changes how they look, sound and are named. `src/core/` is not touched.

Included:
- A typed theme registry (pure data) with a palette, species display names and scene/audio hooks for later specs.
- A theme store (current theme, toggle, persistence, system preference default).
- Applying the palette to the page as CSS variables, `data-theme` and `color-scheme`.
- A 64 px Sun/Moon toggle in the header, with an anime.js animation.
- A short, reduced-motion-safe transition when the theme changes.
- Theme-aware species names everywhere the UI says "Blue Blobs" / "Orange Spikes".
- Tests for the pure parts and a contract test between the palette and the stylesheet.

Out of scope (later specs): restyling components beyond recoloring, critter models, 3D lighting/props, particles, confetti shapes, sounds.

Constraints from the project rules apply throughout: strict TypeScript with no `any`; `src/core` untouched; React state is never bound to animated transforms; no setState in `useFrame`.

## Glossary

- **Theme**: one complete look, identified by a `ThemeId`: `spooky-dark` or `bath-light`.
- **Palette**: the named colors of a theme (UI surfaces, text, accents, species colors, scene colors).
- **Theme registry**: the single pure module that defines both themes.
- **Species display name**: the player-facing name for `PLAYER` / `ENEMY` in the current theme.

## Requirements

### Requirement 1: Theme registry

**User Story:** As a developer, I want every theme-dependent value in one typed place, so that adding or tuning a theme never means hunting through components.

#### Acceptance Criteria

1. THE registry SHALL export `ThemeId = 'spooky-dark' | 'bath-light'`, a `ThemeDefinition` type and a `THEMES: Record<ThemeId, ThemeDefinition>` containing both themes.
2. EACH `ThemeDefinition` SHALL contain `id`, `mode` (`'dark' | 'light'`), a `palette`, `species` display data for `PLAYER` and `ENEMY` (name, plural, short description for screen readers), and reserved slots for `scene` and `audio` configuration that later specs fill in.
3. THE `palette` type SHALL be identical for both themes, so a missing color is a compile error.
4. THE registry module SHALL import nothing from React, Three.js or the stores, so it can be unit tested in the Vitest node environment.
5. THE registry SHALL export `speciesName(themeId, species)` returning the display name.
6. Species display names SHALL be: dark `Ghosts` / `Pumpkins`; light `Ducks` / `Crabs`.

### Requirement 2: Theme state, default and persistence

**User Story:** As a player, I want the game to remember my theme and start in a sensible one.

#### Acceptance Criteria

1. A Zustand `themeStore` SHALL expose `themeId`, `setTheme(id)` and `toggleTheme()`.
2. THE initial theme SHALL be the saved choice from `localStorage` (key `chompchomp.theme`) when there is one, otherwise `spooky-dark` (decision D11). The system `prefers-color-scheme` SHALL NOT be read.
3. (Merged into 2.2.)
4. A corrupt, unknown or unreadable saved value SHALL be ignored (no throw) and the next rule in 2.2 applies.
5. WHEN the theme changes, THE new value SHALL be written to `localStorage`; a failing write (private mode, quota) SHALL NOT throw or break the game.
6. THE choice logic SHALL be a pure function `resolveInitialTheme({ saved })`, and the storage access SHALL be behind an injectable interface, so both are testable without a DOM.
7. THE game SHALL NOT read or follow the system color scheme, at startup or during a session (decision D11).
8. Changing the theme SHALL NOT reset, pause or alter the current match, belts, selection, undo history or speed.

### Requirement 3: Applying the theme to the page

**User Story:** As a player, I want the whole page to switch look at once with no flash of the wrong theme.

#### Acceptance Criteria

1. BEFORE the first React render, THE app SHALL set `data-theme="<id>"` and `color-scheme` on `<html>` and write every palette entry as a CSS custom property on `:root`.
2. EVERY palette key SHALL map to a documented CSS variable name (`--color-<kebab-key>`); a single exported function SHALL perform the mapping.
3. WHEN the theme changes, THE same function SHALL update the variables on `:root`.
4. THE stylesheet SHALL NOT hard-code any color that belongs to the palette; colors in `src/index.css` SHALL come from `var(--...)`.
5. THE `<meta name="theme-color">` tag SHALL be set to the theme's page background and updated on change.
6. `COLORS` in `src/ui/tokens.ts` SHALL stay available for the 3D scene, but its theme-dependent values SHALL be read from the active palette (`getPalette()`), not duplicated.
7. A contract test SHALL fail when `src/index.css` references a `var(--color-...)` that no palette key produces, or when a palette key is never used.

### Requirement 4: Theme toggle

**User Story:** As a player (or a grown-up next to one), I want one obvious button that switches between night and day.

#### Acceptance Criteria

1. THE header SHALL contain a `ThemeToggle` button of at least 64x64 px on coarse pointers (48 on fine), always visible in both orientations.
2. THE toggle SHALL show a Moon icon in light mode (tap = go to dark) and a Sun icon in dark mode (tap = go to light), using the project's icon library.
3. THE toggle SHALL be a native `<button role="switch">` with `aria-checked` true in dark mode and an accessible name "Dark mode".
4. IT SHALL be operable by touch, mouse and keyboard (Enter/Space) and show a visible focus ring in both themes.
5. WHEN pressed, THE icon SHALL play a short anime.js turn-and-swap animation on its own ref (about 350 ms); under `prefers-reduced-motion` the icon SHALL swap with no animation.
6. THE toggle SHALL NOT use React state for the animated rotation or scale.
7. THE toggle SHALL NOT take focus away from the belt or toybox, and SHALL never be disabled (it works while a match is playing).

### Requirement 5: Theme change transition

**User Story:** As a player, I want switching themes to feel like a smooth swap and not a jump or a flicker.

#### Acceptance Criteria

1. WHEN the theme changes, THE page SHALL cross-fade surface, text and border colors over about 300 ms using a CSS `transition` that is enabled only for the duration of the switch (a temporary class on `<html>`), so it never slows ordinary hover or press effects.
2. UNDER `prefers-reduced-motion: reduce`, THE switch SHALL be immediate with no transition.
3. THE store SHALL expose a monotonically increasing `themeEpoch` and a `subscribe`-able change so that non-React code (the 3D scene, audio) can react outside React's render path.
4. THE switch SHALL NOT remount the canvas or the Zustand game store, and SHALL NOT drop frames below 30 fps on the reference iPad during the switch (best effort; record the measurement or state that it was not measured).
5. SWITCHING repeatedly and quickly (10 taps in 3 seconds) SHALL NOT stack timers, leak listeners or leave the page in a half-transitioned state; the final theme SHALL always win.

### Requirement 6: Theme-aware species names and copy

**User Story:** As a player, I want the game to call my creatures what they look like.

#### Acceptance Criteria

1. EVERY place in `src/ui/` and `src/store/` that prints "Blue Blobs", "Orange Spikes", "Blobs" or "Spikes" SHALL use `speciesName(themeId, species)` instead.
2. THE `SPECIES_NAMES` constant in `tokens.ts` SHALL be removed or turned into a function of the theme.
3. Screen-reader labels (territory bar, winner banner, lock chip, sandbox tabs) SHALL use the active theme's species names.
4. A search in `src/` (excluding `docs/` and tests that assert history) for the old names SHALL return nothing when this spec is done.
5. WHEN the theme changes, THE visible names SHALL update at once with no reload.
6. Sticker text is unchanged (decision D13) and level names are handled by the theme-neutral level copy in themed-ui-restyle (requirement 8, decision D14). This requirement covers only the two species names.

### Requirement 7: Palettes and accessibility

**User Story:** As a player with low vision or color blindness, I want both themes to be readable.

#### Acceptance Criteria

1. IN both themes, normal text vs its background SHALL have contrast >= 4.5:1, large text and UI component borders >= 3:1 (WCAG 2.2 AA). A pure test SHALL compute and assert this for every foreground/background pair declared in the registry.
2. THE two species SHALL NOT be distinguished by hue alone: palettes SHALL keep a luminance difference of at least 1.5:1 between the player and enemy head colors, and later specs SHALL add silhouette cues (recorded here as a constraint; verified in themed-critters).
3. THE dark palette SHALL be deep indigo/plum (not pure black) with warm pumpkin and moonlit blue accents; THE light palette SHALL be warm cream/sky with duck yellow and crab coral accents. Exact values are fixed in design.md section 3.
4. FOCUS rings SHALL be visible at >= 3:1 against both adjacent colors in both themes.
5. NOTHING in either theme SHALL flash faster than 3 times per second.

### Requirement 8: Quality gates

**User Story:** As the maintainer, I want the theme system to be safe to extend.

#### Acceptance Criteria

1. `src/core/` SHALL be unchanged.
2. `npm run build`, `npm run lint` and `npm test` SHALL pass.
3. NEW pure modules (`themes`, `resolveInitialTheme`, `themeStorage`, `paletteToCssVars`, `contrast`) SHALL have Vitest tests in the node environment (no DOM library is added).
4. NO `any` types SHALL be introduced.
5. THE game SHALL be playable start to finish in both themes with the toggle used mid-match (manual check; note any size or device that was not checked).

## Open questions (ask the owner; do not assume)

1. **Palette hex values** in design.md section 3 are proposals. After seeing them in the browser, show the owner a screenshot of both themes and ask for approval or tweaks before building the later specs on top of them.
2. **Header crowding.** Already decided (D16): if the header overflows at 390 px after task 4.1, move the toggles into a small menu and say so in the task notes. No need to ask again.
| D22 | **Dark-mode board frame is an old toy fence** (low rail, pointed pickets, corner posts), not a quilted border (themed-scene-fx requirement 3.5 and design section 4 are superseded for dark mode). The light-mode frame stays a white tub rim, made whiter like a bathtub. Decided by the owner during themed-scene-fx task 3.2. |
| D23 | **Props share slots across themes, and sit at the sides and back only.** Both themes use one slot table (`src/scene/stage/propsLayout.ts`): a light prop stands where its similar-sized dark partner stands (candle jack / shampoo bottle, candle jack / sponge, candle jack / bubble cluster, gravestone / soap bar, bat bunting / towel rail, trick-or-treat candy pail / swim ring), so a prop can be redesigned without moving anything. The play canvas next to the side panel is only about 640 px wide, so props stay within |x| 5 and behind the front keep-out band (z <= 2). The dark-mode moon lamp was replaced by a trick-or-treat candy pail (owner: it looked like a second moon). The light-mode towel is two different towels (white striped and yellow) hung over a rail, not a folded block. Decided by the owner during themed-scene-fx task 3.3. |
| D24 | **Both particle layers stay, and the 3D one is made richer.** The CSS `ArenaAtmosphere` (wisps / bubbles floating over the board) stays together with the 3D ambient particles (themed-scene-fx task 4). The 3D particles are soft sprites, not spheres. Day mode gets shimmering pastel soap bubbles plus twinkling gold sparkles instead of plain bubbles; night keeps soft fireflies and wisps. Decided by the owner during themed-scene-fx task 4.3. |
| D25 | **Scene budgets: trim triangles now, instance the tiles only if a real frame-rate reading needs it.** themed-scene-fx measured the scene over its budgets (76-84 draw calls and 71-76k triangles, critters excluded, against 40 and 60k); the 64 tiles were most of it. The owner chose to lower the rounding detail of the tiles and the light frame (no visible change), which brings triangles to about 34-35k, and to leave the draw calls (the 64 separate tiles) until a frame-rate reading on the iPad or laptop shows a need. Decided by the owner during themed-scene-fx task 7.1. |
| D26 | **Phones are played in portrait only.** Landscape phones are not a design target; tablets and desktop keep their current layouts. Whether a sideways phone shows a friendly 'turn your phone' hint is still an open question of the mobile-ui spec. Decided by the owner when the mobile-ui spec was started. |
| D27 | **Mobile test and layout answers.** Real phone: a OnePlus 15 with Chrome; small-screen test: Chrome DevTools with the iPhone SE option. No landscape hint for phones. The sticker tray stays open until dismissed. The lock chip may move onto the arena corner, and any self-explanatory label on the phone layout is shortened or dropped (the full text stays as the accessible name). Decided by the owner during the mobile-ui spec. |
| D28 | **Audio follows the scene theme.** The audio layer picks recipes, plays `themeSwitch` and starts the ambience crossfade from `sceneThemeId` (`src/scene/sceneThemeStore.ts`), not `themeStore.themeId`, so sound changes at the same moment as the visuals (about 160 ms after the tap, or at once under reduced motion). A switch undone before the scene flips plays no `themeSwitch`. Supersedes themed-audio design section 6 item 6 and the wording of requirement 5.4. Decided by the owner at the start of themed-audio. |
| D29 | **A tie plays `lose`.** The gentle "aww" also plays on a draw ("It's a tie!"). Decided by the owner during themed-audio (after task 5.2). |
| D30 | **Calmer repeats.** `themeSwitch` is quieter. `peekMiss`, the sound heard most often (about 240 times in a 4x match), is soft, low and relaxing, almost sleepy, not a pitched blip or squeak. The number of sounds stays as it is. Decided by the owner during themed-audio. |
| D31 | **The sound control opens its menu with a plain tap.** No long-press, which mouse users cannot use and touch users do not discover. Tapping the speaker opens a small menu: a Sound on/off switch, the 3 volume steps and the Music switch. The size is `var(--touch)`, like the theme toggle (56 px touch / 48 px mouse); the owner accepted it. Supersedes themed-audio requirements 4.1 (tap = mute, `aria-pressed`) and 4.4 (long-press). Decided by the owner during themed-audio. |
| D32 | **Soft taps on the other buttons.** Direction change, the sticker menu's move arrows, speed, Reset and "Play again" play `uiTap`. Decided by the owner during themed-audio. |
| D33 | **Volume steps** Quiet / Medium / Loud = master gain 0.25 / 0.5 / 0.8. Decided by the owner during themed-audio. |
| D34 | **Lower again.** The dark-mode `peekMiss` is lowered to E3 falling to D3 (165 to 147 Hz) with a darker breath; the owner still heard it as too high at 220 Hz. `themeSwitch` goes down again (0.38 to 0.34); `win` is trimmed 0.7 to 0.66 so the 6 dB spread (requirement 2.5) allows it. The owner listens in Chrome on a laptop; real-phone listening happens after the push, on the live domain. Decided by the owner during themed-audio. |
| D35 | **Ambient music is on by default** (replaces D17). Sound effects and music both start with the first tap or key press; nothing plays before it, because browsers block sound until the player has interacted with the page. Once the home screen exists (home-and-settings), its first tap is that moment. A saved choice always wins, so a player who turned Music off keeps it off. Decided by the owner at the end of themed-audio. |
| D36 | **Phone header keeps one menu button.** On the phone layout (portrait, at most 640 px wide) the sound and theme controls stay inside the single 'Sound and theme' menu button (D16), at every phone width, not only at 520 px and below. The narrow-window rule at 520 px (any aspect ratio) stays for desktop windows. Decided by the owner during mobile-ui task 1.2. |
| D37 | **Phone board size and lock chip.** At 360 x 640 the board may be about 1 px per tile below mobile-ui requirement 2.3 (33.5 / 22.6 px against 34 / 24); the camera is not changed to make up for it. On the phone layout the lock chip sits in the arena's top-left corner, under the header, with its words. Decided by the owner during mobile-ui task 1.2. |
| D38 | **Phone slot editing: no Done, no visible Move buttons, a delete badge on the slot.** On the phone layout (mobile-ui): (1) the tray shows only the direction cross for a directional sticker and goes back to the sticker cards by itself after one direction tap (tapping the slot again reopens it); (2) Remove is a small x badge inside the top-right corner of the selected slot (visual about 24 px, tap area about 44 px that does not reach the neighbouring slots), replacing the green tick, shown on the selected slot only; (3) Move left and Move right stay in the page as visually hidden buttons for screen readers and keyboards (WCAG 2.2 criterion 2.5.7 needs a non-drag alternative to dragging), and the wider layouts keep the popover with all its buttons. If dragging a belt slot proves hard on a real touch screen (task 3.5), the arrows come back. Decided by the owner during mobile-ui task 1.3. |
| D39 | **One-line sticker text on phones; the delete badge pokes out a little.** On the phone layout the sticker description over the arena is one line: src/ui/phone/shortTips.ts holds a short text (at most 34 characters, so it fits 360 px at 14 px) for each sticker, shown instead of the core tooltip (the core text stays on wider screens; src/core is not edited). The smallest width the layout is designed for is 360 px; the iPhone SE (375 x 667) is the small-phone check (D27). The x badge on the selected slot is about 22 px and pokes out of the corner by about 4 px; the belt row gets a 4 px side margin so slot 6 and its badge are not cut off. Decided by the owner at the end of mobile-ui task 1.3. |
| D40 | **Sandbox on phones, and the sheet convention.** On the phone layout the sandbox shows a 48 px tab bar (Ghosts or Ducks | Pumpkins or Crabs, each with its tile count, plus a gear button) between the belt strip and the sticker cards; this makes the arena smaller in the sandbox only (about 27% of the height at 360 x 640, 29% at 375 x 667, 43% at 390 x 844), which the owner accepted. Start facing and Gives up after N misses are in a sheet that rises from the very bottom of the screen over everything, including the control bar. Sheets in this game are native dialogs with a heading, a 48 px Close button, Escape and a tap on the dim backdrop to close (src/ui/BottomSheet.tsx; the levels sheet uses the same styles). Decided by the owner during mobile-ui task 3.4. |
| D41 | **The sticker picker is a panel over the arena, and the belt sits next to Play (supersedes the 'tray' of the mobile-ui spec).** On the phone layout the bands are: header, arena, sandbox tab bar (sandbox only), belt strip, control bar. The sticker cards are a non-modal panel over the bottom of the arena (header: a one-line description, 'Size N' and a 48 px Close button; then the 4 x 2 cards), so the arena is 62 to 73% of the height (about 395 px at 360 x 640) and the board is at least 38 / 29 px per tile at 360 x 640, which also removes the D37 shortfall. Empty belt slots show a plus and open the panel; the first one pulses until the panel has been opened once; the panel starts closed. The panel stays open while stickers are added (it closes by itself when the belt is full) and closes with its Close button, a tap outside it and the belt, Escape or Play. Adding a sticker never opens the direction cross; tapping a filled directional slot shows the cross in the same panel, and one tap on it closes it (D38). The panel covers about 60% of the board on 360 and 375 px phones and about 26% on 390 x 844 while it is open; the owner accepted this and declined sliding the board up. The 'Critter Size' caption becomes the 'Size N' pill in the panel header. Decided by the owner during mobile-ui (after task 3.4). |
| D42 | **Browser zoom on phones (mobile-ui open question 4).** On the phone layout the game blocks double-tap zoom and page pinch-zoom (	ouch-action: pan-x pan-y on the page, the app and the sheets; the canvas already has 
| D43 | **No zoom and no camera change for now (mobile-ui open question 1).** The board stays as the layout and the unchanged camera give it: about 38 px per tile at the front row and 28 px at the back at 360 px wide. The owner may want pinch or focus zoom (option C) later; if so it gets its own spec, not a change to mobile-ui. Decided by the owner at mobile-ui task 6.2. |
one), while scrolling inside a sheet still works. The viewport meta tag has no user-scalable=no, so the browser's text size and accessibility zoom settings are left alone. Tablets and desktop keep 	ouch-action: manipulation. Decided by the owner during mobile-ui task 6.3. |
| D44 | **The app opens on the home screen on every load** (home-and-settings open question 1). Decided by the owner at the start of home-and-settings. |
| D45 | **Browser Back on the game screen asks first.** Back (and the Android back gesture) on the game screen does not leave at once: it opens a modal asking whether to go back to the home screen, so an accidental gesture cannot cost the player their match. Confirming goes home (the match is kept, paused); cancelling stays on the game. Back from the home screen behaves normally. The Home button in the header is a deliberate tap and goes home with no question. Supersedes the plain wording of home-and-settings requirement 1.5. Decided by the owner at home-and-settings task 1.2. |
| D46 | **The last chosen level is remembered** across reloads (`lastLevel` in `settingsStore`, validated against the level list) until the campaign spec replaces it with real progress. Decided by the owner at home-and-settings task 1.4. |
| D47 | **Header toggles stay on tablets and desktop.** Only phones move the theme and sound switches into the settings sheet (home-and-settings open question 5). |
| D48 | **No separate calm-mode switch.** The game follows the device reduce-motion setting only (open question 6). |
| D49 | **Reset saved data is included**, with a hold or second-tap confirmation, clearing only `chompchomp.` keys (open question 8). |
| D50 | **Home screen look approved** (home-and-settings task 3.1): the game's own CSS sky and atmosphere with the cheering mother and two little ones (ghost in dark, duck in light), no 3D behind it (open question 3). On the home screen the dark moon sits at the left so the corner buttons do not cover it. Decided by the owner at task 3.1. |
| D51 | **"chompchomp" in the display font stays as the home screen name** until a logo exists (open question 7). The logo goes on the asset list. |
| D52 | **The future home buttons are visible now, marked "not ready yet".** How to play, Adventure and Today's puzzle show on the home screen from the start, so they are not forgotten; tapping one pops out a short "not ready yet" message. Each later spec makes its own button real (open question 9; supersedes the "hidden until they exist" wording of home-and-settings requirement 2.8). Decided by the owner at task 3.2. |
| D53 | **Play remembers only the four levels, not the sandbox.** `lastLevel` is one of L1 to L4 or empty; a saved sandbox choice is never stored, so Play opens the last of the four levels (Level 1 the first time). Supersedes the sandbox part of D46. Decided by the owner at task 3.2. |
| D54 | **Loading screen look approved** (home-and-settings task 6.2, open questions 10 and 15): the home mascot bobbing over the name, three bouncing dots, "Getting ready..." with no progress bar; the failure is "Oops, the toys got stuck!" with a Try again button. Decided by the owner at task 6.2. |
| D55 | **The board loading screen is a priority and shows at once on the first entry to the game.** The owner does not want a long empty screen between the home screen and the 3D board. So the first Play shows "Getting the board ready..." in the same moment, the game screen is mounted two frames later (so the loading screen has painted before the heavy 3D start can block the page), and it stays until the board has drawn its first frame (at least 600 ms, so it never flickers). This replaces the 300 ms wait of home-and-settings requirement 8.5 for this one screen; the 300 ms rule stays for the others and for any later loading screen. Decided by the owner at task 6.4.
| D56 | **The light level changes only the fill light** (ambient and hemisphere); key and rim lights, shadows, fog, the CSS sky and the critters' look stay as designed (home-and-settings open question 11). Decided by the owner at task 7. |
| D57 | **The light level has three steps, Dim, Normal and Bright**, not a slider (open question 12). Decided by the owner at task 7. |
| D58 | **One light level for both themes** (open question 16). Decided by the owner at task 7. |
| D59 | **The light level numbers stay 0.7 / 1 / 1.35** (Dim / Normal / Bright) after the owner looked at the board in both themes (home-and-settings task 7.3). Decided by the owner at task 7.3. |
| D60 | **Tutorial lesson 1 is re-mapped to the picker panel and has 8 steps.** The 'tray', the editor 'Done' step and the `editorClosed` signal are gone. Steps: hello, territory, belt, tap the Peek slot (`slotSelected(1)`), point it at the enemy (`beltFixed`: the belt equals the fixed belt, so a wrong direction does not pass), Play, the spotted lock and the finish, the win. It works on phones (panel and cross) and on wide layouts (popover). The Mega Bonk stays on the belt in lesson 1 (the picker is not taught there). Decided by the owner at the start of the tutorial spec. |
| D61 | **Tutorial guidance is strict, and Home and Settings are blocked while a lesson runs.** Only the spotlighted control, Skip and Escape work. The ways out are Skip and the browser Back question (D45), which ends the lesson only when the player confirms. Decided by the owner at the start of the tutorial spec. |
| D62 | **The tutorial is a course of lessons, not one match.** It must teach the objective of the game (more tiles at the round limit, or knockout) and every sticker (all eight), and may span several levels; new lessons are added to the tutorial spec (requirement 11, design section 13). Lesson opponents are data outside `src/core` (no preset is added there). Supersedes open question 3 of the tutorial spec. Decided by the owner at the start of the tutorial spec. |
| D63 | **Lesson opponents are data, and the game store gains a `'LESSON'` opponent kind.** Lessons 2 and later are defined in `src/tutorial/lessons.ts` and built with the same rebuild the sandbox uses. No preset is added to `src/core`. The Levels sheet and the remembered level (D53) ignore the new kind. The campaign spec's `'CAMPAIGN'` kind can share the code. Decided by the owner at the start of the tutorial spec. |
| D64 | **Course flow.** The first Play runs lesson 1 only; its end offers "Next lesson"; How to play opens a list of all lessons, each startable at any time; Skip ends the course for now. Decided by the owner at the start of the tutorial spec. |
| D65 | **Lessons stay separate from the campaign for now.** The campaign spec decides later whether to combine them (for example as chapter 0). Decided by the owner at the start of the tutorial spec. |
| D66 | **Five lessons are enough,** as long as a player ends up understanding the objective and every sticker (checked by the course test and the child test). Decided by the owner at the start of the tutorial spec. |
| D67 | **The lessons are designed freely and no longer use Levels 1 to 4.** The engine showed that Frog Peek and Mega Bonk cannot win Level 1 (the enemy starts 5 tiles away and Mega Bonk reaches 3), so the owner said the tutorial may drift from the four presets and each lesson may have the opponent that teaches best. Five lessons, each with its own opponent, start belt and fixed belt, found by running the real engine and proved by `tutorialBelts.test.ts`: (1) Spot and bonk (Frog Peek, Mega Bonk; turn the Peek Down), (2) Far away (Far Scope, Chase Hop; "too far", add a Chase Hop), (3) Close by (Dizzy Peek, Rocket Hop; point the Rocket Hop Down; player Peek patience 1), (4) Make more (Clone Egg; the enemy hides in its shell, so the win is more tiles at round 10), (5) Hide! (Hidey Shell; a hunting enemy bonks the start belt, the Shell saves it). Supersedes the draft course table of tutorial requirement 11.4 and the Level 1 premise of lesson 1. Decided by the owner during tutorial task 1.2. |
| D68 | **The first Play starts lesson 1 by itself, with a switch in the URL.** The first Play from the home screen (lesson 1 neither done nor skipped) starts the tutorial. A query switch overrides that: `?tutorial=off` (also `0`, `false`, `no`) never auto-starts, `?tutorial=on` (also `1`, `true`, `yes`) starts lesson 1 on every first Play of the page load, for testing and demos. The owner expects to make the daily challenge the default first-Play target later, so the decision lives in one small function (`firstPlay.ts`) that the daily-puzzle spec can change. The exact switch names are the implementer's reading of "a toggle on the url". Decided by the owner at tutorial task 2.1. |
| D69 | **No first-use sticker tips.** The five lessons teach every sticker, so tutorial requirement 9 is dropped and `chompchomp.tutorial` holds only the per-lesson status. Decided by the owner at tutorial task 2.1. |
| D70 | **Lesson 1 wording approved.** Eight steps: hello, tile bar ("More tiles wins! Or bonk them all!"), belt ("Your plan runs in order, then again!"), "Tap the frog!", "Make the frog look down!" (wrong way: "Not that way. Look down!"), "Press Play and watch!", "Watch! It looks, then bonks.", "Knocked out! You win!". Lessons 2 to 5 get their own approval at task 7.4. Decided by the owner at tutorial task 2.1. |
| D71 | **The tutorial says "the Peek", not "the frog".** The sticker on the belt is a pair of eyes, and the core name "Frog Peek" has no frog in the game. Steps 4 and 5 now read "Tap the Peek!" and "Make the Peek look down!" (supersedes those two lines of D70). The owner also suggested renaming the sticker itself so it is easier to understand; that is a game-wide change and waits for the exact names. Decided by the owner during tutorial task 4.1. |
| D72 | **Two stickers are renamed for players: Frog Peek is "Peek" and Far Scope is "Far Peek".** The sticker is a pair of eyes (there is no frog anywhere), and with Dizzy Peek the three now read as one family. `src/core` is not edited: the engine keeps its names, and the UI prints names through `src/ui/stickerCopy.ts` (`stickerName`), the way `levelCopy.ts` handles level names; a test fails if a component prints the core name directly. The other six names and all tooltips are unchanged. Earlier specs and `docs/balance-report-v2.md` keep the old names as history. Decided by the owner during tutorial task 4.1. |
| D73 | **Lessons 2 to 5 wording approved** as proposed at tutorial task 7.4: Far away (8 steps), Close by (9), Make more (7), Hide! (8). Lessons 2, 3 and 5 let the child watch the starting belt fail first, then fix it and press Play again. Decided by the owner during tutorial task 7.4. |
| D74 | **No read-aloud** (tutorial open question 1). Task 4.3 and requirement 7.6 are dropped; the live region still speaks each step to screen readers. Decided by the owner during tutorial task 7.4. |
| D75 | **The guide has no name** (tutorial open question 7). Decided by the owner during tutorial task 7.4. |
| D76 | **How to play is on the home screen only**, not in the game header (tutorial open question 8). Decided by the owner during tutorial task 7.4. |
| D77 | **In every lesson the child's Critter starts in the middle of the board** (cell 27: row 4, columns 4 and 5, facing left), not at the engine's default (left edge of row 2), so it is the first thing the eye finds. `LessonMatch` gained `playerHead`; the engine already takes a start cell, so `src/core` is unchanged. All five lessons were searched again with the real engine and keep their approved wording (lessons 1 and 3 are still won only by "down"); the enemies were placed so no body wraps round a board edge. Lesson 5 decided the cell: of the four middle cells only 26 and 27 give a hunter layout that works. Decided by the owner during the tutorial phone test. |
| D78 | **The lessons and the campaign stay separate; the map has one "Learn" node.** The five lessons are not campaign levels (D67) and winning one records no campaign progress. The Adventure map starts with a single Learn node that opens the existing lessons sheet (`LessonsSheet`) with its ticks; it has no stars and never gates a level. Level 1 is open from the start. The Learn node is highlighted until lesson 1 is done or skipped. Only the home Play auto-starts lesson 1 (D68), Adventure never does. Supersedes campaign requirement 8.1, task 5.4 and open question 7 (answer: no). Decided by the owner at the start of the campaign spec. |
| D79 | **A campaign level carries a `LessonMatch`, and the game store generalizes the `LESSON` path.** `CampaignLevel.match` is the same `LessonMatch` the lessons use (enemy belt, start cells, facings, patience, round limit), so one rebuild serves both and the level lab runs either with `runLesson`. Levels 1 to 4 build their `match` from `OPPONENT_PRESETS` (null start cells, default patience). The store gets `ActiveOpponentId` member `'CAMPAIGN'` and one shared private helper behind `selectLesson` and a new `selectCampaignLevel`; the sandbox must not inherit a campaign level's cells or patience; existing store tests stay unchanged. Supersedes the nested `enemy` / `player` objects of campaign design section 3 and task 3.1. Decided by the owner at the start of the campaign spec. |
| D80 | **Chapter 1 order: Sleepyhead, Lil' Bonker, Copy Crowd, Sneaky Snoop.** The lab (`docs/campaign-balance.md`) showed Lil' Bonker is much more forgiving than Copy Crowd (85% against 16% of the belts searched), so the two swap places against the old preset order. Names and blurbs are the ones already in the game (`levelCopy.ts`). Decided by the owner at campaign task 1.5.
| D81 | **More than 12 levels, introduced slowly.** The campaign launches with more than the 12 of open question 1. Stickers are not all brought in early: each new sticker or idea gets several levels of practice before the next one is required, so a child can get the hang of it first. Chapter 1 uses only Peek, Bonk and Clone Egg. The exact number of levels and chapters is shown to the owner at task 1.6. Decided by the owner at task 1.5.
| D82 | **Sticker order as recommended, and no hand-feeding (open question 3).** Order: Peek, Bonk, Clone Egg; then Hidey Shell and Rocket Hop; then Far Peek, Dizzy Peek and Chase Hop, at the slow pace of D81. The game never tells the player which sticker or which order to use: a level's start belt never already wins it (except a chapter's first level, `gift`), and at least one level is built so that the default belt (Peek, Bonk, Clone Egg, in that order, with any directions) always loses and the player must re-order the stickers to win. Decided by the owner at task 1.5.
| D83 | **New levels get a number and a placeholder name** (open question 8). The four chapter 1 levels keep their names; the owner will write the rest later. Names and blurbs live in one data module (`src/campaign/levels.ts`). Decided by the owner at task 1.5.
| D84 | **Difficulty target (open question 9).** A 5-year-old should be able to finish chapter 1 without help; chapters 2 and 3 stretch older players. Decided by the owner at task 1.5.
| D85 | **New stickers are a reward, never a requirement.** No level forces the player to use a sticker; every level can be won without the newest one. The level right after a sticker is unlocked is built so that using it is about as easy as not using it, or easier (by the share of winning belts, or the fastest knockout), so the player is nudged but not limited. Supersedes the "introduce one sticker" wording of campaign requirement 2.2 for the required part. Decided by the owner at task 1.6.
| D86 | **After every sticker is unlocked, a chapter of limited-sticker levels.** Once all eight are unlocked, the next chapter's levels each allow only some stickers (a different set per level), so the player has to solve with what is given. These are the only levels where `allowed` is smaller than the unlocked set. Decided by the owner at task 1.6.
| D87 | **Varied start cells, and an "over the edge" level.** The player's Critter does not always start at the engine default (left of row 2): levels use the middle of the board, the edges and the corners. One level is built so that the enemy bonks the start belt across a board edge (the board loops, D-history: the v2 torus), so the player sees it can be done; the test proves the enemy's knockout is a wrap bonk. Decided by the owner at task 1.6.
| D88 | **The campaign does not have to reuse the four presets** (supersedes campaign requirement 1.2 and D80's use of them). The levels are designed freely with the lab; the core presets stay in `src/core` for the Levels sheet and the sandbox. Decided by the owner at task 1.6.
| D89 | **The 27-level list is approved** (campaign task 1.6): 5 chapters (6, 6, 5, 4, 6 levels), placeholder names and blurbs for the owner to rewrite. Level 13 (Far Peek practice) stays although a belt with Far Peek wins less often there (34% against 49%): Far Peek earns its place over Peek when the round limit is short, which is a direction for future levels. Levels 12 (the edge level, 6% of belts win) and 24 (0.4%) stay hard on purpose. Decided by the owner at task 1.6. |
| D90 | **Star rubric (campaign open question 2).** 0 stars: no win. 1 star: a win on tiles. 2 stars: a knockout, or a win on tiles in a level whose own solution wins on tiles. 3 stars: a knockout within the level's par rounds, or, on levels with a star goal, a win with a given sticker on the belt by a given round (for example: use Far Peek and win by round 12). The star goal nudges a sticker without limiting the belt: any win still earns 1 or 2 stars. The five levels that practise a new sticker (7, 10, 13, 16, 18) have a star goal for that sticker, by their par round; more can be added. Stars never go down on a replay. Decided by the owner before campaign task 2.1. |
| D91 | **Two locked sticker states in the toybox (campaign open question 4).** In a campaign level every sticker keeps its card. A sticker not unlocked yet is LOCKED and a SILHOUETTE: a dark (dark theme: pale) shape of its emoji, a lock badge and "???" for the name, and its description is not shown. A sticker unlocked but not allowed in this level is LOCKED and DIMMED: its colors and name stay, faded, with the lock badge. Neither adds or drags; a tap shows a short line ("Win more levels to find this one!" / "Not in this level. Try the others!"). Screen readers hear "Locked sticker, not found yet" or "<name>, locked in this level". Decided by the owner before campaign task 3.3. |
| D92 | **The Custom Sandbox has all eight stickers from the start** (campaign open question 5), whatever the campaign progress; so do the four preset levels and the lessons. Decided by the owner before campaign task 3.3. |
| D93 | **Adventure map look approved** (campaign task 4.2): the game's sky, a dotted path from the bottom up, chapter banners as pills, round 64 px nodes with a star pill under each, the next level larger, yellow with a ring, locked levels dashed with a lock, a Learn node first, a header with Home and the total stars, and a level card (enemy figure, name, blurb, best stars, the level's stickers with not-found ones as silhouettes, Play). Until lesson 1 is done or skipped only the Learn node is highlighted, not level 1. The card's sticker list stays as it is (found-but-not-allowed stickers are not listed). Decided by the owner at task 4.2. |
| D94 | **Browser Back on the Adventure map goes home with no question** (nothing can be lost there). Back on the game screen still asks first (D45), Back on home still leaves the site. The app keeps one history entry above home whose state names the screen (game or map); moving between them replaces it. Decided by the owner at campaign task 5.1. |
| D95 | **A hint after two losses in a row (campaign open question 6).** Every level has a one-sentence hint (at most 12 words, placeholders for the owner to rewrite, like the names, D83), shown on the loss banner from the second loss in a row on that level. A hint points at an idea, it does not spell out the belt. Decided by the owner before campaign task 5.2. |
| D96 | **Levels is gone; Play continues the campaign.** The home screen's Levels button is replaced by a **Campaign** button (it opens the campaign map, now titled Campaign) next to Sandbox; the separate Adventure button in the bottom row is removed, so that row holds How to play and Today's puzzle at full width. Play starts lesson 1 the first time as before (D68, `firstPlay.ts` unchanged), and otherwise continues the campaign: the campaign level on the board is resumed as it is, anything else starts the next level to beat (`playTarget.ts`). The header's level button opens the campaign map everywhere. The Levels sheet is deleted; the four old opponents stay in `src/core` (engine tests, balance report) but players no longer reach them. Sandbox is unchanged. Supersedes D46 and D53 (the remembered level is no longer restored or tracked at startup; `lastLevel.ts` and the `lastLevel` setting stay, unused) and campaign requirement 8.3. Decided by the owner after campaign task 6.4. |
| D97 | **The daily puzzle uses the device's local calendar date** (daily-puzzle open question 1). Each player's day rolls over at their own midnight; moving the clock forward is not prevented, moving it back changes nothing (`lastSeenDate`). Decided by the owner at the start of the daily-puzzle spec. |
| D98 | **A daily puzzle is its own opponent kind.** The game store gets `'DAILY'` in `ActiveOpponentId`, `selectDailyPuzzle(match, belt, puzzleId, rules)` sharing `applyOwnMatch`, and `daily: { puzzleId, match, rules } | null`; the campaign store, the campaign header and `CampaignResult` ignore it. The belt length limit is `beltLimit` in the game store (null means 6), enforced by the store actions and shown as locked slots; `src/core` is untouched. Supersedes daily design section 7 ("`startCampaignLevel`") and task 4.2 ("campaign store and the dock"). Decided by the owner at the start of the daily-puzzle spec. |
| D99 | **One seeded random, shared.** `src/daily/generator/seeded.ts` re-exports `seededRandom` from `src/ui/backdrop/backdropConfig.ts` (the audio tests and the particle layout already use it) instead of copying it. Decided by the owner (delegated to the implementer) at the start of the daily-puzzle spec. |
| D100 | **While a daily puzzle is on the board the header level button says "Today's puzzle" and opens the Daily screen** (not the campaign map, D96). Back on the Daily screen goes home with no question, like the map (D94). Decided by the owner at the start of the daily-puzzle spec. |
| D101 | **A daily puzzle is a set of optional rules, like Wordle with a twist.** Each puzzle has a fixed intended answer (`solution`) but the player may win another way. Every puzzle may set its own: the allowed stickers (any subset of the eight, not tied to campaign progress; unset means all eight), the belt limit (`maxLength`, unset means 6), its own 3-star goal (`starGoal`, D90 style) and the start cells and facings of both Critters (`match`). The data format, validator, generator and screen read these as separate optional rules, so a new kind of rule is one new field and one check, not a rewrite. Supersedes daily requirement 2.2 (3 to 5 allowed stickers, always a Peek) and the fixed candidate recipe of design section 5. Decided by the owner at the start of the daily-puzzle spec. |
| D102 | **The daily streak has a silent grace day** (daily-puzzle open question 2). A win after exactly one missed day keeps the streak going (the streak goes up by one) as long as no grace day was used in the 7 days before the missed day; two or more missed days in a row always reset it. The player is never told: there is no message, no counter and no setting, and the week marks still show the missed day as missed. The streak shown for today is kept while a win today could still bridge a single missed day. Decided by the owner at daily-puzzle task 1.2. |
| D103 | **The daily puzzle is for streak players, not for the 5-year-old.** Its audience is people who come back every day for the streak (like Wordle), and the owner wants it for daily play per user. D9 (the 5-year-old as design target) still governs the rest of the game, but the daily puzzle may be harder and written for older players: its difficulty, wording and hint rules are chosen for that audience and are re-checked with the owner at each approval stop (open questions 3, 4, 5, 6, 7). Decided by the owner at daily-puzzle task 1.2. |
| D104 | **Daily difficulty follows the weekday, and the player sees it** (daily-puzzle open question 3). Easy on Monday and Tuesday, medium Wednesday to Friday, hard on Saturday and Sunday, the same in every week; the Daily card shows the difficulty word. Decided by the owner at daily-puzzle task 2.1. |
| D105 | **The pool has 406 puzzles (58 weeks), generated only after the owner approves a sample week** (open question 6; the owner wrote "4 pool", read as 406, to be confirmed). A pool that is used up repeats. Decided by the owner at daily-puzzle task 2.1. |
| D106 | **Sample week answers and a partial pool** (daily-puzzle task 2.3). (1) Knockouts are preferred to wins on tiles, and star goals get a deadline before the last round whenever the solution allows it; (2) easy stops at 60% of searched belts winning; (3) the difficulty windows (easy 20 to 60%, medium 3 to 20%, hard 0.1 to 1.5%) stay as they are until real players have tried the puzzles; (4) the ideal answer is 3 stickers, preferred by the generator and never told to the player; (5) only a first part of the pool is generated and committed: 81 of the 406 puzzles (the owner stopped the run), and the rest is generated in a later session (`docs/daily-pool.md`, task 2.5). Decided by the owner at task 2.3. |
 |
| D107 | **The daily puzzle has no hint** (daily-puzzle open question 4). No hint button, no hint after lost tries, no "first sticker" help; the player works it out, like Wordle. The store has no `hint` action and the screen has no hint control. Decided by the owner at the start of daily-puzzle task 2.4. |
| D108 | **The daily puzzle has no reward beyond the streak counter and the stars** (daily-puzzle open question 5, the recommended option). No badges at 7, 30 or 100 days, no new art or sound for it. A badge can be added later as one new decision. Decided by the owner at the start of daily-puzzle task 2.4. || D109 | **The look of the Daily screen is approved** (daily-puzzle task 5.1): the card with the date, enemy figure, difficulty word, toolbox, belt slots, streak and week marks, as in the screenshots at 360x640 and 1366x768 in both themes; the card stays at the top on wide screens. Decided by the owner at daily-puzzle task 5.1. |
| D110 | **The name stays Today's puzzle** (daily-puzzle open question 7), and the card keeps the line "Puzzle N" (the day count since 2026-01-01). Decided by the owner at daily-puzzle task 5.1. |
| D111 | **Tell how to win before the match** (owner request after the daily-puzzle spec). The Daily card shows the 3-star line (the banner's words) on every puzzle, and a dashed box "No bonking here! Win on tiles: have more than the <enemy> at round N." (plus "Clone Eggs help!" when Clone Egg is allowed) when Mega Bonk is not allowed; the campaign level card shows the same box when Mega Bonk is not usable (no level today). On narrow phones the week marks, the figure and Play are a little smaller so the card fits 360 x 640 without scrolling. Decided by the owner after the daily-puzzle spec. |
| D112 | **A settled match skips to the end by itself** (owner, after the daily-puzzle spec). While a match plays, the store plays the rest of it ahead on a copy at each new round; when no tile count can change any more before the round limit, the match jumps to its end and the banner says that nothing could change. The winner, the rounds and the stars are exactly what playing on would give; src/core is untouched. Not in tutorial lessons, and not on Step. Decided by the owner after the daily-puzzle spec. |
| D113 | **Today's puzzle is a full-width button under Play** on the home screen (owner, after the daily-puzzle spec), with its status line; Play still continues the campaign (D96). Decided by the owner after the daily-puzzle spec. |
