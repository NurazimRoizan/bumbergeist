# Requirements: Tutorial

> Spec 3 of 5 in the "game shell" series: mobile-ui -> home-and-settings -> **tutorial** -> campaign -> daily-puzzle. Depends on **mobile-ui** (the phone layout and touch sizes), **home-and-settings** (the "How to play" button on the home screen, the settings and saved-data reset) and **theme-foundation** (themes, species names). Decisions D1-D27 are in the "Series context and decision log" at the top of `theme-foundation/requirements.md`; read it first. D9 matters most here: the design target is a 5-year-old, widening to older players.

> **What home-and-settings built (decisions D44-D59):** the home screen (`src/ui/home/HomeScreen.tsx`) already shows this spec's button, marked "not ready yet" (D52): it is the entry with id `tutorial` in `HOME_SLOTS` (`src/ui/home/homeSlots.ts`); set `ready: true` and give it a real `onSelect`, no layout change needed. The app has two screens, `home` and `game` (`src/store/screenStore.ts`); a new screen means extending that store and `AppShell` (`src/ui/shell/AppShell.tsx`), which keeps the game screen mounted, pauses it when covered, and asks before the browser Back button leaves it (D45). Every saved key must start with `chompchomp.` so Reset saved data clears it (`resetApp` in `src/ui/settings/resetApp.ts` also needs to reset your in-memory store first). The settings sheet is a list of sections (`src/ui/settings/sections.tsx`). Play remembers only Levels 1 to 4 (D53). Overlays use `src/ui/BottomSheet.tsx`; the first board has its own loading screen (`src/ui/loading/`, D55).

> **What mobile-ui built (read before designing screens; decisions D36-D41):** the phone layout is five bands in one column (header, arena, sandbox tab bar in the sandbox only, belt strip, control bar). Things a tutorial will point at: the pulsing '+' on the first empty belt slot (it pulses until the sticker picker has been opened once), the picker panel over the arena (it opens from any empty slot), tapping a filled directional slot to show its direction cross, the red x badge on the selected slot to remove it, dragging a slot out to a trash band above the belt, and the Play row. Overlays should use src/ui/BottomSheet.tsx or the same non-modal approach as the picker panel; do not cover the belt strip or the control bar unless the step needs it.

## Introduction

The game is a plan-then-watch puzzle. The player builds a **belt** of stickers; the critters run the belt in order, over and over; the player cannot steer during the match. To win, a player needs to understand five things that nothing in the game teaches today:

1. The goal: end with more tiles than the other side, or knock the other side out completely.
2. The belt is the plan: it runs left to right and then starts again.
3. A **Peek** sticker looks in a direction; if it finds a bad guy, the bad guy is **spotted** (the `!` target).
4. A **Mega Bonk** only works on a spotted bad guy within 3 tiles.
5. Direction matters, and Play only watches (the player edits before the match, then watches).

Today a new player meets a board, a belt of pictures and four buttons, with only one tooltip line per sticker and a hint that appears when the belt has no hammer. A child cannot read those lines. This spec adds a short, guided first match that teaches those five things by doing them, can be skipped at any moment, and can be replayed from the home screen.

### Included

- A scripted, guided first match on Level 1 (Sleepyhead), built from a small data script and a pure state machine.
- A coach overlay: a spotlight on what to touch, a pointing hand, a speech bubble from the theme's mascot, picture-first (icons and very short words).
- Rules for staying unstuck: hints after a pause, friendly redirects after a wrong tap, Undo still works.
- Saved progress (done, skipped), auto-start on first play and replay from the home screen.
- Proof that the tutorial belts do what the script says (tests against the real engine).
- Phone, accessibility and reduced-motion behavior.

### Out of scope

- New levels or progress (the campaign spec) and the daily puzzle (its own spec).
- Teaching Clone Egg, Hidey Shell and the two hops in depth (open question 5: a light first-use tip, or left to the campaign spec).
- Voice acting or recorded audio. Read-aloud with the browser's speech voice is an open question (1).
- Changing the engine, belts, stickers or levels (`src/core` is untouched), or the store contract beyond reading it and setting the opponent and belt through existing actions.
- Analytics of any kind (no network).

Constraints from the project rules apply: strict TypeScript, no `any`; `src/core` untouched; React state is never bound to animated transforms; no `setState` in `useFrame`; no camera change without asking the owner.

## Glossary

- **Tutorial**: the guided first match.
- **Step**: one beat of the script (one thing to look at or do).
- **Signal**: a fact read from the stores that can complete a step (for example "slot 1 was selected", "the belt changed", "playback started", "the match finished").
- **Coach overlay**: the layer that dims the screen, spotlights one element and shows the bubble.
- **Anchor**: the element a step points at, found by a `data-tour` attribute.
- **Guide**: the mother figure of the player's species (ghost in dark, duck in light) that "speaks" the bubbles.

## Requirements

### Requirement 1: When it runs

**User Story:** As a new player, I want to be shown how to play without asking; as a returning player, I want it out of my way.

#### Acceptance Criteria

1. THE first time a player presses **Play** on the home screen (open question 2), THE game SHALL start the tutorial instead of going straight to the board, unless it was already completed or skipped.
2. A **How to play** button on the home screen (the reserved slot from home-and-settings) SHALL start the tutorial at any time, replacing the current match with a fresh tutorial match; it SHALL be shown only once this spec exists.
3. A **Skip** control SHALL be visible and reachable on every step (at least 48 x 48 px, a clear label and icon), ending the tutorial at once and leaving the game as it is; Escape SHALL do the same on desktop.
4. COMPLETING or skipping SHALL be saved (`chompchomp.tutorial`: version, `status` of `none`, `skipped` or `done`) through the safe storage wrapper, and SHALL NOT start again by itself afterwards. Reset saved data (home-and-settings) SHALL clear it.
5. A skipped tutorial SHALL stay available from How to play; it SHALL NOT nag.
6. LEAVING the game screen (Home, a browser Back) in the middle of the tutorial SHALL end it as skipped but SHALL NOT mark it done; "How to play" starts it again from step 1.

### Requirement 2: What it teaches (the script)

**User Story:** As a 5-year-old, I want to learn by touching, with pictures, in a minute or two.

#### Acceptance Criteria

1. THE script SHALL be pure data (an ordered list of steps) with no more than 9 steps, taking about 60 to 120 seconds of play.
2. IT SHALL teach, in this order: (a) who is who and what wins (the territory bar, "more tiles wins"); (b) the belt is the plan and runs in order; (c) the Peek sticker and its direction; (d) pressing Play and watching; (e) spotted (`!`) means a target; (f) Mega Bonk smashes a spotted bad guy; (g) a win.
3. THE player SHALL do at least three things themselves: change a direction, add or keep a Mega Bonk, and press Play.
4. EVERY step's text SHALL be at most 8 words, with a picture (the sticker or element it names) so it works for a child who cannot read; the species names come from `speciesName(themeId, species)` and change with the theme.
5. THE text SHALL be in one data module (`tutorialScript.ts`), not spread through components, so it can be edited, translated and tested for length.
6. THE script SHALL use only the existing sticker names, tooltips and icons, and the existing level 1 opponent.

### Requirement 3: Guided interaction

**User Story:** As a child, I want only the right thing to be touchable, so I cannot get lost.

#### Acceptance Criteria

1. EACH step SHALL dim the screen except for its anchor (the spotlight) and point at it with a hand or arrow; taps outside the spotlight SHALL do nothing except Skip (open question 4: the strict version is recommended for the first match).
2. A STEP that waits for a signal SHALL advance by itself when the signal arrives (for example the belt changed); a step that only explains SHALL have one large **Next** button (at least 56 px high) and also advance on a tap anywhere on the bubble.
3. IF nothing happens for 8 seconds on a step that waits, THE hand SHALL pulse and the bubble SHALL repeat its text; after 20 seconds it SHALL show the answer (for example it selects the right slot for the child). THE tutorial SHALL NEVER stay stuck.
4. IF the player does something unexpected that the guide allows (for example Undo, or a Reset), THE tutorial SHALL return to the nearest sensible step, not break; actions the guide does not allow are blocked by 3.1.
5. THE match SHALL stay pausable by Skip and by the existing lifecycle (a hidden tab pauses it); the tutorial SHALL resume where it was.
6. THE tutorial SHALL NOT change the engine, the preset opponent or the rules; it only starts a Level 1 match, sets the player's starting belt through the existing store action and watches the stores.

### Requirement 4: The tutorial belts are proven by tests

**User Story:** As the maintainer, I want a guarantee that the lesson actually works.

#### Acceptance Criteria

1. THE tutorial SHALL define two belts: a **starting belt** that fails in a way the script explains (for example the Peek looks the wrong way, so the Bonk finds nothing), and the **fixed belt** the child reaches by following the steps (the Peek turned the right way).
2. A TEST SHALL run both belts through the real simulation against the Level 1 opponent (using the pure engine, no browser) and assert: the starting belt does not win and the first Bonk fizzles; the fixed belt spots the target, bonks it and wins; and the win comes within the round limit.
3. A TEST SHALL assert every step's anchor name exists in a list of known anchors, every step has text of at most 8 words, and every step with a signal can be reached from the previous one by that signal.
4. IF the engine, the preset or a sticker changes in a way that breaks the lesson, THESE tests SHALL fail.

### Requirement 5: State machine and signals

**User Story:** As a developer, I want the logic separate from the drawing.

#### Acceptance Criteria

1. A PURE reducer `tutorialReducer(state, event)` SHALL hold `status` (`idle`, `running`, `done`, `skipped`), the current step index and the time spent on the step; events are `start`, `signal`, `next`, `tick`, `skip` and `restart`.
2. A PURE function `signalsFrom(snapshot)` SHALL turn a snapshot of the game and editor stores (selection, belt keys, playback, spotted lock, winner) into the signals the steps wait for.
3. A THIN subscriber SHALL feed store changes into the reducer outside React's render path; the overlay SHALL render from the reducer state.
4. THE reducer and `signalsFrom` SHALL have Vitest tests in the node environment: a full run by signals, skipping at each step, a stuck step reaching the hint and the answer, an unexpected action returning to a sensible step, and restart.
5. THE state SHALL NOT be part of `useGameStore`; it has its own small store.

### Requirement 6: Coach overlay

**User Story:** As a player on any screen, I want the pointer and the bubble to be where I am looking.

#### Acceptance Criteria

1. THE overlay SHALL draw the spotlight around the anchor (with padding), the pointing hand and the bubble with the guide figure; the bubble SHALL NOT cover the anchor, and SHALL stay inside the safe area (pure placement functions, tested).
2. ON the phone layout (mobile-ui) THE overlay SHALL work with the bands: anchors are the territory bar, the belt strip, a slot, the tray or the editor, the Play button and the arena; the bubble goes above or below the anchor, whichever has room, never over the belt strip or the control bar when they are the anchor.
3. THE overlay SHALL follow the anchor when the window resizes, the phone rotates, the address bar moves or the layout shifts (for example the tray swapping to the editor), without a visible jump.
4. THE overlay SHALL use palette variables and the display font in both themes; the guide figure and bubble use the theme's mascot (reusing the winner figures), no raw colors.
5. ANIMATION (the hand, the bubble rising in, the spotlight easing) SHALL use anime.js on refs, transform and opacity only, and SHALL be off under `prefers-reduced-motion` (static hand, no easing).
6. THE overlay SHALL not intercept taps inside the spotlight (the anchor stays fully operable) and SHALL not block the 3D canvas's rendering or the playback.
7. THE overlay SHALL appear above every other layer except the settings dialog if it is opened, and SHALL not interfere with the confetti or the winner banner (the last step uses the winner banner as it is).

### Requirement 7: Accessibility

**User Story:** As a player who cannot see the screen well, or who uses a keyboard, I want the lesson to work too.

#### Acceptance Criteria

1. EACH step's text SHALL be announced to screen readers (a polite live region) when the step starts; the overlay SHALL be a dialog-like region with a label ("How to play"), and focus SHALL move to the Next or the anchor's control as appropriate, and return to a sensible element on exit.
2. THE tutorial SHALL be completable by keyboard (Tab, Enter, Space, Escape).
3. THE bubble and the spotlight edge SHALL meet the contrast rules (text AA, UI 3:1) in both themes.
4. NO step SHALL have a time limit that fails the player; the hints only help.
5. NOTHING SHALL flash faster than 3 times per second (the pulsing hand is slow).
6. IF read-aloud is accepted (open question 1), IT SHALL be off by default for screen-reader users who already hear the live region, SHALL be stoppable, and SHALL fail silently when the browser has no voice.

### Requirement 8: Integration with the other screens

**User Story:** As a player, I want the tutorial to feel like part of the game.

#### Acceptance Criteria

1. WHEN the tutorial starts, THE game SHALL select Level 1, set the tutorial's starting belt (through the existing store actions, with an Undo-free fresh state) and reset the match; it SHALL NOT mix with a match in progress (How to play replaces it).
2. WHEN the tutorial ends (done or skipped), THE player's belt SHALL remain as the tutorial left it if done; if skipped, it SHALL be restored to what it was before the tutorial started (the tutorial remembers it).
3. THE first tap that starts the tutorial counts as the audio unlock gesture; step events MAY map to existing sound cues when themed-audio exists (no new cues are required by this spec).
4. THE settings sheet's Reset saved data SHALL also return the tutorial to `none`.
5. THE campaign spec SHALL be able to call `startTutorial()` as its first level and read `status`; this spec exposes both and nothing more.

### Requirement 9: First-use sticker tips (optional, open question 5)

**User Story:** As a player, I want a tiny reminder the first time I use a sticker I have not met.

#### Acceptance Criteria

1. IF accepted, THE first time each of Far Scope, Dizzy Peek, Clone Egg, Hidey Shell, Rocket Hop and Chase Hop is added to the belt, THE game SHALL show one short bubble with its picture and its existing tooltip, once, remembered in `chompchomp.tutorial`.
2. THE tip SHALL not block play and SHALL disappear on its own after 4 seconds or on any tap.
3. IF declined, THIS requirement is dropped and the campaign spec decides.

### Requirement 10: Quality gates

**User Story:** As the maintainer, I want this covered by checks.

#### Acceptance Criteria

1. `src/core/` SHALL be unchanged.
2. `npm run build`, `npm run lint` and `npm test` SHALL pass.
3. ALL new pure modules (script, reducer, signals, placement, storage) SHALL have Vitest tests in the node environment.
4. A SCRIPTED run in the browser SHALL play the whole tutorial by signals at 360 x 640 and 1366 x 768 in both themes and keep screenshots of each step.
5. A CHILD TEST SHALL be done by the owner with a young child (the D9 target) on the OnePlus 15, reported as: finished without help, where they got stuck, what they did not understand; or stated as not done. Changes it asks for are made as follow-ups.
6. `docs/assets-required.md` SHALL list any art the owner may supply (guide figure, hand pointer, step pictures) with the placeholders described.

## Open questions (ask the owner; do not assume)

1. **Read-aloud.** Many 5-year-olds cannot read. The browser can speak text with its built-in voice (no files, no cost, but the voice depends on the device and may sound robotic). Recommendation: **yes, a small speaker button on the bubble that reads the step, off until tapped**, silent when no voice exists. Alternative: none, rely on pictures. The owner may prefer recorded voices later (a separate task).
2. **Auto-start.** Start the tutorial on the very first Play (recommended), or only from a "How to play" button?
3. **Where it lives.** The recommendation is that the tutorial is a guided run of **Level 1 itself**, so there is no extra level to build. An alternative is a separate "Training" level before Level 1 with its own opponent; that needs a new preset in `src/core` (a core change, so a decision for the campaign spec).
4. **Strict or soft guidance.** Strict (only the highlighted thing is touchable) is recommended for the first match because it makes getting lost impossible; soft (everything touchable, bubbles only) feels freer but a child may wander. Which?
5. **Other stickers.** Teach only Peek and Bonk now (recommended, they are enough to win Level 1) and show a one-time tip the first time another sticker is used (requirement 9), or leave the others entirely to the campaign levels?
6. **Child test.** Is there a young child who can test it, and when? Without it, requirement 10.5 stays "not done".
7. **Guide character.** The mother ghost or duck as the speaker is recommended (the figures exist). Does she need a name?
8. **Header shortcut.** On phones the header is tight (mobile-ui). Recommendation: the tutorial is reached from the home screen only, not from the game header.
