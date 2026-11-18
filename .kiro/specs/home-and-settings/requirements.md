# Requirements: Home and Settings

> Spec 2 of 5 in the "game shell" series: mobile-ui -> **home-and-settings** -> tutorial -> campaign -> daily-puzzle. Depends on **mobile-ui** (the phone layout bands and the 48 px touch rules) and uses **theme-foundation** (themes, storage wrappers). Decisions D1-D27 are in the "Series context and decision log" at the top of `theme-foundation/requirements.md`; read it first. Independent of themed-audio, but the sound rows of the settings plug into the sound settings that spec creates.

> **What mobile-ui built (read before designing screens; decisions D36-D41):** the phone layout is five bands in one column (header, arena, sandbox tab bar in the sandbox only, belt strip, control bar). The header has one 'Sound and theme' menu button (HeaderMenu.tsx) that this spec replaces with the settings sheet. Sheets use src/ui/BottomSheet.tsx (a native dialog that rises from the bottom edge over everything, with a heading, a 48 px Close button, Escape and a tap on the backdrop); build the settings sheet with it. The sticker picker is a panel over the arena (PickerPanel.tsx), not a sheet. Phone-only code switches on usePhoneLayout() or the CSS media query in src/ui/phone/phoneLayout.ts. A home screen that sits in front of the game should keep the .app-layout structure behind it unchanged.

## Introduction

Today the game opens straight on the board. There is no front door, no one place for the choices a player (or a parent) makes, and the header carries every switch. What exists:

- `App` renders only `AppLayout` (the game screen). There is no router and no notion of a "screen".
- The header holds the level button (opens a Levels sheet), round progress, territory bar, lock chip and the theme toggle. themed-audio adds a sound toggle there.
- The only saved settings are the theme (`chompchomp.theme`) and, later, the sound settings (`chompchomp.sound`). Both go through the safe storage wrapper in `src/store/keyValueStorage.ts`.
- The levels are four presets (Sleepyhead, Copy Crowd, Lil' Bonker, Sneaky Snoop) plus the Custom Sandbox, chosen in a sheet.

This spec adds:

- A **home screen** shown when the game opens: the game's name, a mascot, one big Play button, the levels, the sandbox and a settings button.
- A **settings sheet**: appearance (theme), sound (when themed-audio exists), motion, about and credits, and a way to clear saved data.
- A tiny **screen state** (`home` or `game`) so the player can go back and forth without losing the match, and so the phone's Back button does the natural thing.
- The header changes that follow from that (a Home button, a settings button) and, on phones, the move of the theme and sound switches into the settings.

### Included

- The home screen (themed, phone and desktop), its buttons and its first-launch behavior.
- Screen navigation, pausing when leaving the game, the browser Back button.
- The settings sheet and the new persisted settings.
- Header changes and where the theme and sound switches live.
- Credits and licences for the bundled fonts, icons and libraries.
- Placeholders in the home screen layout for the tutorial, campaign and daily entries (hidden until their specs land).

### Out of scope

- Tutorial content, campaign levels and progress, the daily puzzle (the next specs; this spec only leaves room for their buttons).
- Accounts, cloud saves, sharing, leaderboards, in-app purchases.
- New gameplay, belts, the store contract, `src/core`.
- Translations (English only, as now).
- A web app manifest or "install" prompt.

Constraints from the project rules apply: strict TypeScript, no `any`; `src/core` untouched; React state is never bound to animated transforms; no `setState` in `useFrame`; no camera change without asking the owner.

## Glossary

- **Screen**: one of `home` or `game`. The settings and the levels list are sheets over a screen, not screens.
- **Home screen**: the first thing the player sees.
- **Settings sheet**: a dialog with all the choices, a bottom sheet on phones and a centered card elsewhere.
- **Saved data**: everything the game keeps in `localStorage` under the `chompchomp.` prefix.

## Requirements

### Requirement 1: Screen state and navigation

**User Story:** As a player, I want to go back to the start without losing my match.

#### Acceptance Criteria

1. A Zustand `screenStore` SHALL expose `screen` (`'home' | 'game'`), `goHome()` and `goGame()`. It SHALL NOT touch `useGameStore`, so changing screen cannot reset, edit or advance a match.
2. THE app SHALL open on the home screen every time it loads (decision to confirm: open question 1).
3. LEAVING the game screen while a match is playing SHALL pause it (through the existing playback lifecycle); coming back SHALL leave it paused, not running, with the same board, belt, selection and undo history.
4. THE game screen SHALL stay mounted or restore the same state, so the 3D scene does not rebuild every time (decision in the design: the canvas is kept mounted but hidden, or paused, see design section 3).
5. THE browser Back button (and the Android back gesture) on the game screen SHALL return to the home screen instead of leaving the site; on the home screen it SHALL behave normally (open question 2).
6. THE screen state SHALL be a pure, tested module; the History API wiring SHALL be separate and thin.
7. NAVIGATION SHALL work with touch, mouse and keyboard, and move focus to the new screen's main heading or main button.

### Requirement 2: Home screen

**User Story:** As a child, I want one big obvious button that starts the fun; as a parent, I want to find the levels and the settings without hunting.

#### Acceptance Criteria

1. THE home screen SHALL show: the game name, a themed mascot (a cheering mother ghost in dark, a mama duck in light), one large **Play** button, a **Levels** button, a **Sandbox** button and a **Settings** button.
2. **Play** SHALL go to the game screen on the current level (the first time: Level 1). It SHALL be the largest, most prominent control (at least 72 CSS px high on phones).
3. **Levels** SHALL open the existing levels list (the same choices as the header's level button) and, when a level is picked, SHALL go to the game screen with it. **Sandbox** SHALL go to the game screen in the Custom Sandbox.
4. Every button SHALL be at least 56 CSS px high and 48 px wide, with one tap per decision and no confirmation dialogs.
5. THE home screen SHALL fit a 360 x 640 phone without scrolling and, on desktop and tablets, SHALL be centered with a sensible maximum width.
6. THE home screen SHALL show the theme's backdrop (the same `ArenaBackdrop` and atmosphere as the game) so the mood carries over; it SHALL NOT start the 3D board or any new heavy 3D scene (open question 3).
7. THE theme toggle SHALL be reachable from the home screen (in the corner, as in the header).
8. THE home screen SHALL have room, hidden until they exist, for the future buttons **How to play**, **Adventure** and **Today's puzzle**; adding one SHALL NOT need a layout change.
9. THE first tap on the home screen SHALL count as the user gesture that unlocks audio (themed-audio requirement 1).

### Requirement 3: Settings sheet

**User Story:** As a parent, I want one place to change how the game looks and sounds.

#### Acceptance Criteria

1. THE settings button (a gear icon, accessible name "Settings") SHALL open a native `<dialog>` opened with `showModal()`: a bottom sheet on portrait phones and a centered card elsewhere, with the browser's focus trap, Escape to close and a close button of at least 48 x 48 px.
2. THE sheet SHALL contain these sections, each with a heading: **Look** (theme), **Sound** (effects on or off, volume in three steps, music on or off), **Motion** (a short note), **About**, **Saved data**.
3. **Look** SHALL show the two themes as two large buttons (dark: "Spooky", light: "Bath time", with their icons), in one `radiogroup`, and SHALL change the theme at once through the existing theme store (including the scene transition).
4. **Sound** SHALL read and write the sound settings of themed-audio (mute, three volume steps, the ambience switch that is on by default, D35). Until that spec has landed, THE section SHALL be absent (not disabled), and adding it later SHALL NOT need a change to the sheet's structure.
5. **Motion** SHALL say that the game follows the device's "reduce motion" setting, and SHALL NOT offer its own switch unless the owner asks (open question 6).
6. EVERY control SHALL apply immediately (no Save button), be operable by touch, mouse and keyboard, and show its state to screen readers (`role="radio"`, `aria-pressed` or native inputs).
7. THE sheet SHALL work on the home screen and on the game screen, and opening it during a match SHALL pause the match, like leaving the screen does.
8. THE sheet SHALL be readable in both themes at 360 x 640 and with the phone's text size raised to 130%, scrolling inside the sheet when it must, never the page.

### Requirement 4: About, credits and saved data

**User Story:** As the maker, I want the licences honored; as a parent, I want to reset the game.

#### Acceptance Criteria

1. **About** SHALL show the game name, the version from `package.json`, and a **Credits** list naming the bundled fonts (Fredoka via `@fontsource`), the icon library (Phosphor), and the main libraries (React, Three.js, react-three-fiber, anime.js, Zustand), each with its licence name. The list is data in code, not typed text spread over the component.
2. A test SHALL fail if a runtime dependency in `package.json` is neither in the credits list nor in a short, explicit "not credited" list in the same module (so a new dependency cannot slip in unnoticed).
3. **Saved data** SHALL offer one button, **Reset saved data**, that clears every `chompchomp.` key from `localStorage` and puts the app back to its first-launch state (default theme, default sound settings, the home screen). It SHALL need a deliberate action (a press-and-hold of about one second, or a second tap inside the sheet), because it is destructive; a normal tap SHALL do nothing but show how to confirm.
4. THE reset SHALL NOT throw when storage is blocked, and SHALL NOT touch anything outside the `chompchomp.` prefix.
5. THE reset action SHALL be a pure function over an injectable storage interface, tested without a browser.

### Requirement 5: Settings persistence

**User Story:** As a player, I want my choices to be remembered, and a broken storage not to break the game.

#### Acceptance Criteria

1. NEW settings introduced by this spec (if any) SHALL live in one `settingsStore` with a single key `chompchomp.settings`, a version field and validation, reading and writing through `keyValueStorage` (never throws; a corrupt value falls back to defaults).
2. THE theme and sound settings SHALL stay where they are (`chompchomp.theme`, `chompchomp.sound`); the settings sheet reads and writes those stores and does not copy them.
3. THE last chosen level MAY be remembered (open question 4); if it is, it SHALL be validated against the level list on load.
4. DEFAULTS SHALL be applied when nothing is saved: dark theme (D11), effects on and music on (D35, which replaced D17).
5. THE storage logic SHALL be pure and tested with an injectable storage; no DOM library is added.

### Requirement 6: Header and game screen integration

**User Story:** As a player in a match, I want to get home or to the settings in one tap, and not be crowded by switches.

#### Acceptance Criteria

1. THE game screen's header SHALL gain a **Home** button (a house icon, accessible name "Home") and a **Settings** button (a gear, name "Settings"), each at least 48 x 48 px.
2. ON the phone layout (mobile-ui), THE theme toggle and the sound toggle SHALL move out of the header into the settings sheet, so the header keeps its two-row budget (mobile-ui requirement 2.1); on wider layouts both quick switches SHALL stay in the header as they are (open question 5).
3. THE Home button SHALL pause the match and go to the home screen; the match SHALL still be there when the player comes back (requirement 1.3).
4. THE level button SHALL keep working as it does today.
5. NOTHING in the header SHALL change for screen readers except the added buttons and the moved switches (their names stay "Dark mode" and "Sound").

### Requirement 7: Themes, phones and accessibility

**User Story:** As any player, I want the new screens to feel like the rest of the game and to be easy to use.

#### Acceptance Criteria

1. THE home screen and the settings sheet SHALL use the existing palette variables, fonts, button styles and shape language in both themes; no raw colors (the style contract test still applies).
2. ALL text SHALL meet the contrast rules of theme-foundation (AA); focus rings and reduced-motion handling SHALL be unchanged.
3. THE home screen's entrance (mascot, buttons) MAY animate with anime.js on refs, short and calm; under `prefers-reduced-motion` it SHALL appear with no animation.
4. THE phone layout of mobile-ui SHALL not be changed by this spec except for the header buttons (6.1, 6.2) and the Home button.
5. BOTH screens SHALL work from 360 x 640 up to desktop, in portrait and landscape (landscape phones need not look designed, D26, but SHALL not break).

### Requirement 8: Quality gates

**User Story:** As the maintainer, I want the shell covered by checks that run without a browser.

#### Acceptance Criteria

1. `src/core/` SHALL be unchanged.
2. `npm run build`, `npm run lint` and `npm test` SHALL pass.
3. NEW pure modules (the screen store, the settings storage and validation, the reset function, the credits check) SHALL have Vitest tests in the node environment.
4. A scripted visual check SHALL record screenshots of the home screen and the settings sheet at 360 x 640, 375 x 667, 390 x 844, 768 x 1024 and 1366 x 768 in both themes.
5. `docs/assets-required.md` SHALL list the new art the owner may supply (logo, home mascots, home backdrop) with the code-drawn placeholders described.

## Open questions (ask the owner; do not assume)

1. **Open on the home screen every time?** Recommendation: yes on every load (a clear front door and a place for the first-gesture audio unlock). Alternative: skip home when a match is in progress, which cannot happen after a reload because matches are not saved.
2. **Browser Back.** Should Back on the game screen go to the home screen (needs History API entries)? Recommendation: yes, it is what phone players expect, and Back from the home screen then leaves the site.
3. **Home background.** Recommendation: the themed CSS backdrop plus the existing mascot art (cheering ghost and duck from the winner banner), no 3D. A live idle board behind the menu would be charming but costs a second canvas or a hidden-and-shown one; decide later if wanted.
4. **Remember the last level** across reloads? Recommendation: yes, a single small saved value, until the campaign spec replaces it with real progress.
5. **Header switches on wider screens.** Recommendation: keep the theme and sound toggles in the header on tablets and desktop (one tap), and move them into the settings only on phones.
6. **Calm mode.** Should there be its own "reduce animations" switch besides following the device setting? Recommendation: not yet; the device setting already works.
7. **Name, logo and tagline.** The page title is "chompchomp". Is that the final name? Is there a logo? Until then the home screen shows the name in the display font as a placeholder, and the logo goes on the asset list.
8. **Saved-data reset.** Recommendation: include it (hold to confirm), clearing only this game's keys.
9. **Future buttons** (How to play, Adventure, Today's puzzle): hidden until their specs land (recommended), or shown disabled as a teaser?
