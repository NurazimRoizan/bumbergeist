# Design: Home and Settings

## 1. Current state

- `main.tsx` calls `initTheme()` and renders `<App />`, which renders `AppLayout` (header, arena with the 3D canvas, dock). There is no router and no screen state.
- Saved data today: `chompchomp.theme` (`ui/theme/themeStorage.ts`). themed-audio adds `chompchomp.sound`. Both use the safe wrapper `store/keyValueStorage.ts` (never throws).
- The winner banner already has four inline-SVG illustrations (`ui/banner/winnerFigures.tsx`): a cheering mother with two little ones per species, coloured by palette classes. These are the mascots to reuse on the home screen.
- Overlays are native `<dialog>` elements (`LevelsSheet`): focus trap, Escape and backdrop come from the browser.
- Dependencies for the credits: `@fontsource-variable/fredoka`, `@phosphor-icons/react`, `@react-three/drei`, `@react-three/fiber`, `animejs`, `react`, `react-dom`, `three`, `zustand`.

## 2. Pieces

```
src/store/screenStore.ts        pure: screen, goHome, goGame            (+ test)
src/store/settingsStore.ts      new settings, validation, storage        (+ test)
src/store/resetSavedData.ts     pure: clear every chompchomp.* key       (+ test)
src/ui/shell/historySync.ts     thin: History API <-> screenStore         (browser only)
src/ui/shell/AppShell.tsx       chooses the screen, keeps the game mounted
src/ui/home/HomeScreen.tsx      the front door
src/ui/home/Mascot.tsx          wraps winnerFigures with a calm entrance
src/ui/settings/SettingsSheet.tsx   the dialog and its sections
src/ui/settings/sections/*.tsx  Look, Sound, Motion, About, SavedData
src/ui/settings/credits.ts      data: name, licence, link kind; + test against package.json
```

`App` becomes `AppShell`. `AppLayout` (the game screen) is unchanged except for the header buttons.

## 3. Screens and keeping the game alive

`screenStore` holds `screen: 'home' | 'game'`. The shell renders both screens in the tree:

- The **game screen** (`AppLayout`) is always mounted after the first visit, so the match, the belt, the selection, the undo history and the 3D scene survive trips to the home screen. When the home screen is up, the game screen is hidden (`hidden` attribute plus `inert`, so it cannot be tapped or focused) and **paused**:
  - the canvas gets `frameloop="never"` while hidden, so nothing is drawn (R3F's own switch, set from the screen state, not per frame);
  - the JavaScript loops (idle motion, ambient particles, candle flames) are suspended through the same suspend mechanism they already have for a hidden tab (`suspendIdle('hidden')` and the matching hooks), with one more reason, `screen`;
  - playback is paused through the existing lifecycle (`attachPlaybackLifecycle` already pauses on a hidden tab; the shell calls the same pause on `goHome()`).
- The **home screen** is shown on top, full viewport, only while `screen === 'home'`.

Fallback if holding the canvas costs too much memory on a low-end phone: unmount the game screen on the home screen. The stores keep the match, so only the scene rebuilds (a short wait). Decided by measurement in task 2.1 and noted in the task.

First load: `screen = 'home'`; the game screen mounts on the first `goGame()` (so the home screen paints fast, before any 3D work).

## 4. Browser Back (History API)

`historySync` is the only code that touches `history` and `popstate`:

- `goGame()` pushes one entry (`history.pushState({ screen: 'game' }, '')`); the URL does not change (no router, no deep links).
- A `popstate` event with no game entry sets `screen = 'home'` without pushing.
- `goHome()` called by the Home button goes `history.back()` when the current entry is the game entry, so the stack never grows with every trip.
- On the home screen Back behaves normally (leaves the site).
- The module takes `history` and `window` as arguments, so a fake can test the sequences (home, game, back; game, home button, game, back).

## 5. Home screen

Phone (portrait, mobile-ui rules):

```
+---------------------------+
|                    (o)(*) |   theme toggle, settings
|                           |
|        chompchomp         |   name in the display font
|       [ mascot art ]      |   mother + two little ones, cheering
|                           |
|   [       P L A Y       ] |   72 px high, glowing, the only green
|   [ Levels ] [ Sandbox ]  |   56 px high
|                           |
|   (reserved: How to play, |   hidden until their specs land
|    Adventure, Today)      |
+---------------------------+
```

- Layout is a centered column with `max-width: 420px`, vertically distributed with `justify-content: space-between` inside the safe area; it fits 360 x 640 without scrolling by letting the mascot shrink (`clamp`) first.
- Desktop and tablet: the same column, centered, with the mascot larger.
- The backdrop is the existing `ArenaBackdrop` plus `ArenaAtmosphere` (they take no props today; the shell mounts them behind the home screen). No 3D.
- Entrance: the mascot and buttons rise 12 px and fade in over 350 ms, staggered by 60 ms, with anime.js on refs (transform and opacity only); a short, slow bob on the mascot. Reduced motion: no animation.
- **Play** calls `goGame()`; **Levels** opens the existing levels sheet from the home screen and, on choosing, `goGame()`; **Sandbox** selects `CUSTOM` and `goGame()`. `LevelsSheet` is reused as it is (it already takes `open` and `onClose`); the choice goes through `useGameStore.selectOpponent` as today.
- The reserved row is a `<nav>` with a `slots` array of buttons; each later spec adds one entry to the array. Entries with `visible: false` are not rendered.

## 6. Settings sheet

A native `<dialog>` like `LevelsSheet`, opened with `showModal()`. One component, sections rendered from a short list (`SECTIONS`), so a later spec can add a section by adding one entry. Sections:

| Section | Content | Source of truth |
| --- | --- | --- |
| Look | Two big radio buttons (Spooky, Bath time) with the theme icons | `themeStore` (`setTheme`) |
| Sound | effects on/off, volume low/medium/high, music on/off | themed-audio's sound store; **not rendered until it exists** |
| Motion | one line: "Calm animations follow your device's reduce-motion setting" | none |
| About | name, version (`package.json`, read at build time via Vite's `define` or a JSON import), Credits list | `credits.ts` |
| Saved data | Reset saved data (hold to confirm) | `resetSavedData` |

The sheet is a bottom sheet in portrait up to 640 px wide, a centered card otherwise, with `max-height: calc(100dvh - safe areas - 24px)` and an inner scroll. Closing returns focus to the button that opened it. Opening it on the game screen pauses playback, as in requirement 3.7.

**Hold to confirm** (Reset): press and hold for 1 s; a ring around the button fills (CSS animation on `transform` via a ref-driven anime.js tween, 1000 ms); releasing early cancels; keyboard users hold Enter or Space, or press once to arm and once more within 3 s ("Press again to confirm"). The pure part is `resetSavedData(storage)`; the hold is a small hook with a fake timer test.

## 7. Settings storage

`settingsStore` is created now only if there are settings of our own to keep. With the recommendations in the requirements it holds one value, `lastLevel` (open question 4); if the owner declines, the store is not created and requirement 5 reduces to "no new saved setting". Shape: `{ version: 1, lastLevel: OpponentId | null }` under `chompchomp.settings`, validated with a pure `parseSettings(raw)` that falls back to defaults on anything unexpected.

## 8. Header changes

`Header` gets two buttons at the start and end of the row: Home (house icon) and Settings (gear). On the phone layout the theme toggle and the sound toggle are not rendered in the header; they appear in the Look and Sound sections. On wider layouts the header is unchanged apart from the two buttons. The quick toggles keep their names ("Dark mode", "Sound") and their behavior; `ThemeToggle` and the sound toggle components are reused as they are inside the sheet where a toggle fits, or replaced by the radio buttons where the sheet design is clearer (the Look section uses radios).

## 9. Credits

`credits.ts` exports `CREDITS: readonly Credit[]` (`{ name, role, licence }`) and `NOT_CREDITED: readonly string[]` (packages that need no mention, for example build-only tools, though those are `devDependencies` and so are not checked). A test reads `package.json`'s `dependencies` and fails when a name is in neither list. `docs/assets-required.md` gets a short "Credits" note.

## 10. Testing

- Pure (Vitest, node): `screenStore` transitions; `historySync` with a fake history; `parseSettings`; `resetSavedData` (only `chompchomp.` keys, never throws on a blocked storage); the credits check; the hold-to-confirm timing with fake timers.
- Scripted visual check (puppeteer, mobile emulation for the phone sizes): home and settings at 360 x 640, 375 x 667, 390 x 844, 768 x 1024 and 1366 x 768, both themes; a click-through (Play, Home, Play, Back; settings open and close; theme change in the sheet while the scene stays correct).
- Manual: audio unlock on the first home tap (when themed-audio exists); the real OnePlus 15.

## 11. Risks

| Risk | Mitigation |
| --- | --- |
| A hidden canvas keeps drawing or animating and drains the battery | `frameloop="never"`, suspend reasons for the JS loops, and a check that no animation callbacks run on the home screen (a test through the suspend counters, as for themed-critters) |
| Back button handling traps the player | only one pushed entry, handled in one small module with a fake-history test; Back from the home screen is left alone |
| The credits list goes stale | the test against `package.json` |
| The header buttons crowd the phone header | they move the theme and sound toggles out on phones (requirement 6.2), so the row budget stays the same |
