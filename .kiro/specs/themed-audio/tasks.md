# Implementation Plan: Themed Audio

Order: pure data and tests first (no audio device needed), then the engine against a fake, then real playback with a few cues, then wiring, UI, ambience and verification. The game is playable and silent-safe after every step. Do not edit `src/core/`.

Decision D7 (confirmed by the owner): audio code lives in `src/audio/`, and the `structure` steering rule already lists it.

Prerequisite: theme-foundation complete (theme id, `themeEpoch`, key-value storage pattern).

- [ ] 1. Pure foundations
  - [ ] 1.1 Create `src/audio/recipes.ts` (types, `recipeEnd`, `recipePeak`, `pitchRange`) with `recipes.test.ts`
    - _Requirements: 2.5-2.7, 7.3_
  - [ ] 1.2 Create `voiceLimiter.ts` with `voiceLimiter.test.ts` (cap 12, steal oldest of same cue, per-cue gap, release)
    - _Requirements: 1.5, 1.6_
  - [ ] 1.3 Create `soundSettings.ts` (defaults, validation, injectable storage, never throws) with `soundSettings.test.ts`
    - _Requirements: 4.2, 4.3_
  - [ ] 1.4 Create `catalog.ts` with all 21 cues x 2 themes (design section 3) and `catalog.test.ts` (complete, normalized peaks within 6 dB, frequency/gain bounds, duration limits, filtered noise)
    - _Requirements: 2.1-2.6_
  - [ ] 1.5 Create `cueMap.ts` (`cuesForEffect` using `planEffect` timings and `tickMs`) with `cueMap.test.ts`
    - _Requirements: 3.2, 3.5, 3.6_

- [ ] 2. Engine
  - [ ] 2.1 Create `engineTypes.ts` and `test-utils.ts` (`fakeAudio`: records nodes, automation, connect/disconnect)
    - _Requirements: 1.2, 7.3_
  - [ ] 2.2 Create `engine.ts`: lazy context, unlock on gesture, graph with compressor, voice building from recipes (oscillator and noise buffer), envelopes, pitch variation from an injectable RNG, cleanup on `ended`, polyphony and rate limit, mute/volume, visibility suspend/resume, no-op fallback
    - _Requirements: 1.1-1.9, 2.8_
  - [ ] 2.3 Create `engine.test.ts` against `fakeAudio` (no-op before unlock, nodes return to zero, mute, hidden, dispose)
    - _Requirements: 1.9, 7.3_
  - [ ] 2.4 Check: temporary dev button or console call plays `uiTap`, `bonkHit` and `win` in both themes; tune recipes by ear (note who listened and on what device)
    - _Requirements: 2.2, 2.3, 2.6_

- [ ] 3. Wiring
  - [ ] 3.1 Create `soundStore.ts` and `index.ts` (`getAudio`, `setAudioForTests`)
    - _Requirements: 4.2_
  - [ ] 3.2 Create `wiring.ts`: first-gesture unlock, effect subscription with the `EffectPlayer` seq guard, delayed cues via `delayMs`, cancellation on reset/opponent/belt change, match-end `win`/`lose` once per match, theme and settings subscriptions; start it from `main.tsx`
    - _Requirements: 3.1, 3.3-3.8_
  - [ ] 3.3 Create `wiring.test.ts` with a fake engine and the real game store (effect to cue once per seq, reset cancels, win once per match)
    - _Requirements: 3.1, 3.4, 3.7_
  - [ ] 3.4 Wire the UI sounds explicitly from the existing handlers in `Dock.tsx` and the drag code (sticker add/remove/drop, undo, play/pause/step, not-allowed notice); read those files first and ask if a handler is not where design section 6 expects
    - _Requirements: 3.3_
  - [ ] 3.5 Check: play a full match in each theme; hits land on the visual BONK; 10 rapid taps do not stack harshly
    - _Requirements: 3.5, 3.8_

- [ ] 4. Controls
  - [ ] 4.1 Create `SoundToggle.tsx` (switch semantics, Phosphor icons, anime.js pulse on the icon ref, long-press/chevron volume popover with 3 steps and an Ambience switch, keyboard operable) and place it next to `ThemeToggle` in the header with reserved space
    - _Requirements: 4.1, 4.4-4.7_
  - [ ] 4.2 Check: mute stops sounds at once, setting persists across reload, toggle works on the winner banner screen, works in both orientations
    - _Requirements: 4.5, 6.6_

- [ ] 5. Ambience
  - [ ] 5.1 Create `melody.ts` (two loops) with `melody.test.ts` (scale membership, polyphony <= 3, loop length)
    - _Requirements: 5.1, 5.6_
  - [ ] 5.2 Create `ambience.ts` (look-ahead scheduler, per-theme sub-bus, 600 ms crossfade, ducking for important cues, stop on mute/hidden/dispose; default OFF)
    - _Requirements: 5.2-5.5_
  - [ ] 5.3 Check: ambient is at least 12 dB under cues, ducks under `bonkHit`/`win`, crossfades on theme change, leaves no running timer after mute (inspect with a timer counter in the test double)
    - _Requirements: 5.2, 5.4, 5.5_

- [ ] 6. Verification
  - [ ] 6.1 Confirm `.kiro/steering/structure.md` lists `src/audio/` (it was added when the specs were proofread); fix it if it is missing
    - _Requirements: 7.1_
  - [ ] 6.2 Run `npm run build`, `npm run lint`, `npm test`; confirm `git diff --stat -- src/core` is empty
    - _Requirements: 7.1-7.4_
  - [ ] 6.3 Manual checks (design section 8 and requirement 7.5): unlock on first tap, mute/unmute, theme switch, rapid taps, hidden tab, reduced motion; list browsers and devices not checked
    - _Requirements: 6.3, 6.4, 7.5_
  - [ ] 6.4 Update `docs/assets-required.md` audio section: sounds are synthesized, how to swap a cue for a recorded sample later
    - _Requirements: 2.7_
