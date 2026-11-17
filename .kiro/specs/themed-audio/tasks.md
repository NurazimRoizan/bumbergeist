# Implementation Plan: Themed Audio

Order: pure data and tests first (no audio device needed), then the engine against a fake, then real playback with a few cues, then wiring, UI, ambience and verification. The game is playable and silent-safe after every step. Do not edit `src/core/`.

Decision D7 (confirmed by the owner): audio code lives in `src/audio/`, and the `structure` steering rule already lists it.

Prerequisite: theme-foundation complete (theme id, `themeEpoch`, key-value storage pattern).

- [x] 1. Pure foundations
  - [x] 1.1 Create `src/audio/recipes.ts` (types, `recipeEnd`, `recipePeak`, `pitchRange`) with `recipes.test.ts`
    - _Requirements: 2.5-2.7, 7.3_
    - Done: also `recipeProblems` (structural checks used by the catalog test) and `env`/`hold` helpers. `recipePeak` sums overlapping voices at every breakpoint (safe upper bound for exp ramps).
  - [x] 1.2 Create `voiceLimiter.ts` with `voiceLimiter.test.ts` (cap 12, steal oldest of same cue, per-cue gap, release)
    - _Requirements: 1.5, 1.6_
    - Done: steals the oldest voice of the same cue, else the oldest overall; gap measured from the last accepted play.
  - [x] 1.3 Create `soundSettings.ts` (defaults, validation, injectable storage, never throws) with `soundSettings.test.ts`
    - _Requirements: 4.2, 4.3_
    - Done: reuses `createSafeStorage`; per-field fallback; `VOLUME_GAINS` low/medium/high = 0.25/0.5/0.8 (medium = the 0.5 default; low and high are my guesses, to be confirmed by ear).
  - [x] 1.4 Create `catalog.ts` with all 21 cues x 2 themes (design section 3) and `catalog.test.ts` (complete, normalized peaks within 6 dB, frequency/gain bounds, duration limits, filtered noise)
    - _Requirements: 2.1-2.6_
    - Done: each recipe is scaled to a per-cue level (0.4 to 0.7, 4.9 dB spread). `win` has 5 notes + sparkle, not 6 + sparkle, because of the 6-voice cap. Not judged by ear yet (task 2.4).
  - [x] 1.5 Create `cueMap.ts` (`cuesForEffect` using `planEffect` timings and `tickMs`) with `cueMap.test.ts`
    - _Requirements: 3.2, 3.5, 3.6_
    - Done: delays come from `planEffect` cues (bonkHit on the BONK label delay). Choices: lock lost reuses `peekMiss` (no own cue in the catalog); a blocked slide is silent; `sleep` only for `SLEEP_ZZZ`, not the Zzz after nearly every turn.

- [x] 2. Engine
  - [x] 2.1 Create `engineTypes.ts` and `test-utils.ts` (`fakeAudio`: records nodes, automation, connect/disconnect)
    - _Requirements: 1.2, 7.3_
    - Done: `AudioContextLike` is the subset of Web Audio the engine uses; the compiler checks a real `AudioContext` fits it. The fake moves time only on `advance()`, which fires `onended`. `seeded` re-exports the backdrop's `seededRandom`.
  - [x] 2.2 Create `engine.ts`: lazy context, unlock on gesture, graph with compressor, voice building from recipes (oscillator and noise buffer), envelopes, pitch variation from an injectable RNG, cleanup on `ended`, polyphony and rate limit, mute/volume, visibility suspend/resume, no-op fallback
    - _Requirements: 1.1-1.9, 2.8_
    - Done: one cue play = one limiter voice; stolen/cancelled/muted voices fade out over 15 ms and free their nodes on `ended`. Muted keeps the context suspended. Ambience is a plug-in seam (`createAmbience`) filled in by 5.2. `createSilentEngine` for no Web Audio.
  - [x] 2.3 Create `engine.test.ts` against `fakeAudio` (no-op before unlock, nodes return to zero, mute, hidden, dispose)
    - _Requirements: 1.9, 7.3_
    - Done: 26 tests, also rate limit, 120 ms bonk gap, 12-voice cap, ducking, deterministic +-3 % pitch. Checked in headless Chrome: real context reaches `running` after a click and voice nodes return to 0 after the sounds end. Not heard (no one has listened yet).
  - [x] 2.4 Check: temporary dev button or console call plays `uiTap`, `bonkHit` and `win` in both themes; tune recipes by ear (note who listened and on what device)
    - _Requirements: 2.2, 2.3, 2.6_
    - Built: TEMPORARY dev-only "Sound lab" panel (bottom left, `src/ui/dev/SoundLab.tsx`, lazy-loaded from `App.tsx` under `import.meta.env.DEV`, not in the production bundle) with all 21 cues and a Spooky/Bath switch; also `window.__soundLab.play(cue, theme)`.
    - Listened: the owner tested the sounds and approved them as they are ("sounds good"); no tuning asked for. Device and browser were not stated. Later (D30): `themeSwitch` lowered from 0.55 to 0.38; `peekMiss` remade as a soft low "hmm" (sine 220 to 196 Hz dark, 262 to 220 Hz light, slow 70 ms fade-in, sub-octave and breathy lowpassed noise) at 0.38. The music was lowered a little to keep 12 dB under the new quietest cue. Then (D34, owner listening in Chrome on a laptop): dark `peekMiss` lowered again to 165 to 147 Hz (sub-octave 82.5 Hz); `themeSwitch` 0.38 to 0.34, `win` 0.7 to 0.66 (the 6 dB spread); music peak now 0.079. Real-phone listening: after the push, on the live domain. The panel stays until the 5.3 listening check, then it is removed.

- [x] 3. Wiring
  - [x] 3.1 Create `soundStore.ts` and `index.ts` (`getAudio`, `setAudioForTests`)
    - _Requirements: 4.2_
    - Done: `useSoundStore` (`muted`, `volume` 0|1|2, `ambience`; `setMuted`, `toggleMuted`, `setVolume`, `setAmbience`) is plain UI state, ready for the home-and-settings sheet. Saving is `persistSoundSettings()` (started in `main.tsx`), with `soundStore.test.ts`.
  - [x] 3.2 Create `wiring.ts`: first-gesture unlock, effect subscription with the `EffectPlayer` seq guard, delayed cues via `delayMs`, cancellation on reset/opponent/belt change, match-end `win`/`lose` once per match, theme and settings subscriptions; start it from `main.tsx`
    - _Requirements: 3.1, 3.3-3.8_
    - Done. Theme follows `sceneThemeId` (D28); `main.tsx` passes the scene store in, because `src/audio/` may only import `scene/effects.ts`. Unlock listens to every gesture, not just the first, so a context the browser suspended is resumed (design risk table). Unmuting plays the confirming `uiTap` here, so a settings sheet gets it too. A draw plays `lose` (the spec says `win` only when the player wins); flagged to the owner.
  - [x] 3.3 Create `wiring.test.ts` with a fake engine and the real game store (effect to cue once per seq, reset cancels, win once per match)
    - _Requirements: 3.1, 3.4, 3.7_
    - Done: 12 tests, also theme, settings, gestures and dispose.
  - [x] 3.4 Wire the UI sounds explicitly from the existing handlers in `Dock.tsx` and the drag code (sticker add/remove/drop, undo, play/pause/step, not-allowed notice); read those files first and ask if a handler is not where design section 6 expects
    - _Requirements: 3.3_
    - Done: every handler was where expected. Dock: add `stickerAdd`, remove/trash `stickerRemove`, drag insert/move `stickerDrop`, full/min notices `notAllowed`; UndoToast `undo`; Controls play `playStart`, pause `pause`, step `uiTap`; level start (LevelsSheet pick, banner "Next level") `playStart`. Each plays after the edit, because the edit restarts the match and cancels pending sounds. D32: direction change, popover move arrows, speed, Reset and Play again also play `uiTap`.
  - [x] 3.5 Check: play a full match in each theme; hits land on the visual BONK; 10 rapid taps do not stack harshly
    - _Requirements: 3.5, 3.8_
    - Checked by state in headless Chrome (puppeteer, dev "Sound lab" logs the game engine's `play` calls): one full match per theme at 4x, `win` played once with the banner, max 8 voices, nodes back to 0. `bonkHit` delay = hammer flight (38 ms at 4x, 96 ms at 2x), the same value `planEffect` gives the BONK label. 10 rapid Step taps: 20 requests, rate limits held, 0 voices 100 ms later. Theme switch: `themeSwitch` fired on the scene flip; headless runs at about 29 fps with software rendering, so the flip came 680-1030 ms after the click there (real-device timing not measured). Not heard: whether it sounds harsh. A 4x match asks for about 560 sounds (243 `peekMiss`, 79 `notAllowed`); flagged to the owner as possibly busy.

- [x] 4. Controls
  - [x] 4.1 Create `SoundToggle.tsx` (switch semantics, Phosphor icons, anime.js pulse on the icon ref, long-press/chevron volume popover with 3 steps and an Ambience switch, keyboard operable) and place it next to `ThemeToggle` in the header with reserved space
    - _Requirements: 4.1, 4.4-4.7_
    - Done: native button, `aria-pressed`, name "Sound", SpeakerHigh/SpeakerSlash, anime.js pulse on the icon span. Menu by long-press (reuses `useLongPress`, so 550 ms, not 500) or the arrow button: Quiet/Medium/Loud radio group (arrow keys, Home/End; each pick plays a `uiTap` preview) and a "Music" switch (ambience, default off). Escape and outside tap close it. Size is `var(--touch)` like the ThemeToggle (56 px coarse / 48 px fine), not the 64 px in the spec text; flagged to the owner.
    - Reworked after owner feedback (D31): the long-press and the arrow button are gone. A plain tap on the speaker opens the menu; its first control is a Sound on/off switch. The controls are one `SoundSettingsPanel` (also used by the phone menu, ready for the settings sheet), and the open/place/close logic is `useHeaderPopover`. Checked in headless Chrome, both themes: click opens it with focus on the Sound switch, switching off saves `muted: true`, switching on plays `uiTap`, Escape closes and refocuses the button, a second click closes it.
    - Header crowding (D16): at <= 520 px the sound and theme switches pushed the header to a third row (126 -> 190 px), so on narrow screens both move into a small "Sound and theme" menu (`HeaderMenu.tsx`, sound controls shown directly plus the theme switch); the header is back to 126 px. Wider screens show them in the header. Checked at 375, 390, 520, 521, 844x390 and 1280 px in both themes; no header overflow.
  - [x] 4.2 Check: mute stops sounds at once, setting persists across reload, toggle works on the winner banner screen, works in both orientations
    - _Requirements: 4.5, 6.6_
    - Checked in headless Chrome (state, not sound): mute sets `aria-pressed=false` and saves `{"muted":true,...}`; unmute plays one `uiTap`; mute plus volume survive a reload; on the winner banner the toggle is on top (`elementFromPoint`) and mutes; portrait (menu) and landscape (header) both work. "Stops at once" is covered by the engine test (15 ms fade, voices 0). Not checked: real devices, Safari.

- [x] 5. Ambience
  - [x] 5.1 Create `melody.ts` (two loops) with `melody.test.ts` (scale membership, polyphony <= 3, loop length)
    - _Requirements: 5.1, 5.6_
    - Done: dark = music-box lullaby, A minor pentatonic, 3/4, 66 bpm, 8 bars (tune + soft bass) over a lowpassed night-air hiss; light = marimba tune, C major pentatonic, 4/4, 96 bpm, 8 bars over bandpassed noise with random tiny bubble blips. Max 2 notes at once. The test also checks that the whole bed peaks at least 12 dB under the quietest cue (now 0.079 vs 0.34, after D30/D34).
  - [x] 5.2 Create `ambience.ts` (look-ahead scheduler, per-theme sub-bus, 600 ms crossfade, ducking for important cues, stop on mute/hidden/dispose; default OFF)
    - _Requirements: 5.2-5.5_
    - Done: one 25 ms interval, 120 ms look-ahead on the audio clock, notes via `start(when)`; one sub-bus per theme, 600 ms linear crossfade, the new loop starts at beat 1; ducking is the engine's (0.5x, back over 400 ms). Hidden tab stops it (timer too) and restarts it on return; mute, Music off, stopAll and dispose clear the timer; `cancelPending` (reset) leaves it running. Plugged in through `getAudio()`.
  - [x] 5.3 Check: ambient is at least 12 dB under cues, ducks under `bonkHit`/`win`, crossfades on theme change, leaves no running timer after mute (inspect with a timer counter in the test double)
    - _Requirements: 5.2, 5.4, 5.5_
    - Checked in tests (`ambience.test.ts`, 12 tests, timer counter in the double): 12 dB margin, ducking under bonkHit/win/lose (not taps), 600 ms crossfade, 0 timers after mute / Music off / hidden / stopAll / dispose, never more than 1 timer under rapid toggling, every node freed. Headless Chrome: Music switch saves `ambience: true`, theme switch and mute/unmute raise no errors.
    - Listened: the owner, in Chrome on a laptop, heard the sounds and the music in both themes after D34 and approved them ("all good"). Real phone: not yet; the owner will listen on the live domain after the push.
    - The temporary dev "Sound lab" panel was removed after this check (`src/ui/dev/SoundLab.tsx` deleted, `App.tsx` back to its committed state).

- [x] 6. Verification
  - [x] 6.1 Confirm `.kiro/steering/structure.md` lists `src/audio/` (it was added when the specs were proofread); fix it if it is missing
    - _Requirements: 7.1_
    - Confirmed: it lists `src/audio/` and its import rule (core, store, `scene/effects.ts`). The wiring keeps to that rule: the scene theme store is passed in from `main.tsx`. `src/audio/` takes `ThemeId` as a type-only import from `src/ui/theme/themes.ts` (erased at build time), the same way `src/store/themeStore.ts` does.
  - [x] 6.2 Run `npm run build`, `npm run lint`, `npm test`; confirm `git diff --stat -- src/core` is empty
    - _Requirements: 7.1-7.4_
    - Done: build passes, lint 0 warnings / 0 errors, 1088 tests pass (1 skipped, existing; 920 before this spec). `git diff --stat -- src/core` and `-- src/scene/effects.ts src/scene/effects.test.ts` are empty. No `any`.
  - [x] 6.3 Manual checks (design section 8 and requirement 7.5): unlock on first tap, mute/unmute, theme switch, rapid taps, hidden tab, reduced motion; list browsers and devices not checked
    - _Requirements: 6.3, 6.4, 7.5_
    - Headless Chrome (puppeteer, with the page's `AudioContext` wrapped to count contexts and oscillators): no context on load or after 2 s (no autoplay); the first tap creates it and it runs; a hidden tab suspends it, showing it resumes; while muted, Steps start no voices and showing the tab keeps the context suspended; unmuting resumes it with one tap sound; with reduced motion the theme-switch sound starts 2 ms after the click; 10 rapid speed taps start 10 short tap voices with no build-up. Earlier checks: a full match per theme, header layouts at 375 to 1280 px, menu keyboard use, mute kept across reload, toggle on the winner banner.
    - By ear: the owner, in Chrome on a laptop (both themes).
    - After D35 (music on by default): a new visitor gets no sound before the first tap; a tap on the page background starts the music (5 notes in the first 3 s), and the menu shows Music On. A saved `ambience: false` stays off (0 notes). Checked in headless Chrome by counting the page's oscillators.
    - Not checked: Safari (desktop and iOS), Firefox, any real phone or tablet (the owner plans to test on the live domain after the push), real-device frame rate or theme-switch timing (headless runs at about 29 fps with software rendering).
  - [x] 6.4 Update `docs/assets-required.md` audio section: sounds are synthesized, how to swap a cue for a recorded sample later
    - _Requirements: 2.7_
    - Done: section 8 now says no audio files are needed, where the cues and loops live, the rules the tests keep, and the steps for a later recorded sample (file format, a `sample` catalog kind, level check). The old file list was removed.
