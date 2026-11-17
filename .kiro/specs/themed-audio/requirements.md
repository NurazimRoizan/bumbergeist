# Requirements: Themed Audio

> Spec 5 of 5. Depends on **theme-foundation** (theme id, `themeEpoch`, the shared `src/store/keyValueStorage.ts`). Reads the same game events as `EffectPlayer` (published effects), so it is best built after **themed-scene-fx**, but has no code dependency on it. Decisions D1-D17 are in the "Series context and decision log" at the top of `theme-foundation/requirements.md`; read that first. The code lives in a new **`src/audio/`** folder (decision D7, confirmed).

## Introduction

The game is silent. This spec adds a small, gentle, themed sound layer:

- **Spooky Toybox (dark):** music-box and celesta tones, soft creaks, giggly "boo" blips, wooden knocks.
- **Bath Time (light):** bright marimba/ukulele-like plucks, rubber squeaks, bubble pops, splashes.

Sounds are **synthesized with the Web Audio API in code** (oscillators, noise bursts, envelopes, filters). That means no audio files to find, license or download, tiny bundle size, and instant theme variants. The layer is designed so a recorded file can replace any single sound later through the same name.

Included:
- An audio engine (context creation, unlock on first gesture, master volume, mute, ducking).
- A sound catalog keyed by event name with a synth recipe per theme.
- Wiring to game events (effects, UI actions, win/lose, theme switch).
- A mute/volume control in the header, persisted.
- A very quiet optional ambient loop per theme.
- Safety: autoplay policies, hidden tab, reduced-sound preference, rate limiting.

Out of scope: voice acting, licensed music, spatial 3D audio, haptics.

Constraints: strict TypeScript, no `any`; `src/core` untouched; no new network requests; no `setState` in `useFrame`; audio code lives outside React render (store subscriptions), so game performance is not coupled to it.

## Glossary

- **Cue**: a named sound event, such as `bonk` or `uiTap`.
- **Recipe**: the synthesis description for a cue in a theme (pure data).
- **Unlock**: starting/resuming the AudioContext after a user gesture.
- **Bus**: gain nodes: master, sfx, ambience.

## Requirements

### Requirement 1: Audio engine

**User Story:** As a player, I want sounds to just work when I tap, without surprises.

#### Acceptance Criteria

1. THE engine SHALL create the `AudioContext` lazily on the first user gesture (`pointerdown` or `keydown`) and SHALL resume it if suspended; before that, playing a cue SHALL be a silent no-op (no errors, no queue).
2. THE engine SHALL expose `play(cue, options?)`, `setMuted(boolean)`, `setVolume(0..1)`, `cancelPending()` (stops sound effects that are scheduled or playing and leaves the ambience), `stopAll()` (also stops the ambience), and `dispose()`, behind a small interface so tests can use a fake.
3. THE graph SHALL be: cue voices -> sfx bus -> master (with a gentle limiter/compressor) -> destination, and ambience -> ambience bus -> master.
4. THE master gain SHALL default to a low-to-moderate level (0.5) and a hard ceiling SHALL prevent clipping when many cues overlap.
5. THE engine SHALL cap polyphony at 12 simultaneous voices and SHALL steal the oldest voice of the same cue first.
6. THE engine SHALL rate-limit the same cue (minimum 40 ms between repeats, configurable per cue) so rapid taps never produce harsh stacking.
7. WHEN the document becomes hidden, THE engine SHALL suspend the context; WHEN visible again, it SHALL resume it.
8. WHEN the Web Audio API is unavailable, THE engine SHALL degrade to silence and the rest of the game SHALL be unaffected.
9. Each voice's nodes SHALL be disconnected when it ends; no node leaks (verified by a counter in tests with a fake context).

### Requirement 2: Sound catalog

**User Story:** As a player, I want the right sound for each thing that happens.

#### Acceptance Criteria

1. THE catalog SHALL define these cues, each with a recipe in both themes: `uiTap`, `stickerAdd`, `stickerRemove`, `stickerDrop`, `undo`, `playStart`, `pause`, `peek`, `peekMiss`, `lock` (spotted), `bonkHit`, `bonkMiss`, `clone`, `shell`, `sleep`, `slide`, `popOut` (knocked out), `win`, `lose`, `themeSwitch`, `notAllowed`.
2. Dark recipes SHALL use soft sine/triangle "music box" tones, low filtered noise for creaks and wooden knocks, and short rising/falling tones for giggles; bright high-frequency harshness SHALL be avoided.
3. Light recipes SHALL use plucky triangle/sine marimba notes, filtered noise for splashes, and a short pitch-swept square for rubber squeaks.
4. EVERY cue SHALL be under 1.5 seconds except `win`, `lose` and `themeSwitch` (up to 2 seconds).
5. NO cue SHALL contain sudden loud transients: peak levels SHALL be normalized in recipes so that the loudest cue is no more than 6 dB above the quietest (checked by a pure analysis of the recipe gains).
6. NO cue SHALL be frightening: no screams, no sudden low drones, no dissonant stingers. A pure test SHALL assert pitch ranges and gain limits.
7. A recipe SHALL be pure data (waveform, frequency envelope, gain envelope, filter, noise flag, duration), so it can be tested without an audio context.
8. Variation: repeated cues SHALL apply a small random pitch/time variation (+-3 % pitch) from an injectable RNG so repeats do not sound mechanical, and tests are deterministic with a seeded RNG.

### Requirement 3: Game wiring

**User Story:** As a player, I want what I hear to match what I see.

#### Acceptance Criteria

1. THE audio layer SHALL subscribe to the game store outside React (the same pattern as `EffectPlayer`): it reads `published` effects and maps each effect kind to a cue, using the same sequence numbering to avoid double-playing.
2. Mapping SHALL be a pure function `cuesForEffect(effect)` with tests: Peek hit/miss, Bonk hit/miss/too-far, Clone, Shell, Slide, Sleep, Lock gained/lost, Pop-out.
3. UI events SHALL play: sticker add/remove/drop/undo, play/pause/step, level start, "not enough room" (soft `notAllowed`), theme switch.
4. WHEN the match ends, `win` (player wins) or `lose` SHALL play once, with the same trigger that shows the winner banner.
5. Sounds that belong to an effect SHALL be scheduled using the effect's duration from `planEffect`, so the hit sound lands on the BONK label, not at the launch of the hammer (for example, `bonkHit` delayed by the hammer fly time).
6. WHEN the playback speed changes, scheduled delays SHALL scale the same way the visual cues do (use the same `TICK_MS` and `capDuration`).
7. Reset, opponent change, belt edits and unmount SHALL cancel scheduled-but-unplayed cues (via `cancelPending()`, never `stopAll()`, so the ambience keeps playing) (no sound after the thing it belongs to is gone).
8. Step spam (many effects quickly) SHALL result in at most one `bonkHit` per 120 ms and never more than 12 voices (engine limits apply).

### Requirement 4: Mute, volume and persistence

**User Story:** As a player (or a parent), I want a clear way to turn sound off.

#### Acceptance Criteria

1. (Superseded by D31.) THE header SHALL contain a `SoundToggle` button of `var(--touch)` size with a Speaker / Speaker-Slash icon showing the state, a native `<button>` with `aria-haspopup`/`aria-expanded` and an accessible name "Sound"; a plain tap opens the sound menu, whose first control is a Sound on/off switch (`role="switch"`, `aria-checked`).
2. THE choice (muted or not) and a volume level (3 steps: low, medium, high) SHALL be persisted in `localStorage` (`chompchomp.sound`) with the same safe-wrapper rules as the theme (never throws).
3. THE default SHALL be sound ON at medium volume, starting only after the first user gesture. (`prefers-reduced-motion` is not an audio preference and does not change any audio default.)
4. (Superseded by D31.) THE sound menu SHALL open on a plain tap or click (no long-press) and hold the 3 volume steps; everything SHALL also be reachable by keyboard.
5. WHEN muted, THE engine SHALL stop all voices, silence ambience at once, and `play` SHALL be a no-op.
6. THE toggle SHALL give feedback: its icon animates with anime.js on a ref (small pulse), and, when unmuting, one soft `uiTap` confirms.
7. THE toggle and volume SHALL work in both themes and SHALL NOT affect the game state.

### Requirement 5: Ambient loop

**User Story:** As a player, I want a very quiet atmosphere that doesn't get in the way.

#### Acceptance Criteria

1. EACH theme SHALL have an optional ambient bed generated by synthesis: dark = very quiet slow music-box lullaby loop (8-16 bars, pentatonic, no dissonance) plus a faint night-air noise; light = soft bubbling noise and a gentle marimba loop.
2. THE ambient SHALL be at least 12 dB quieter than cues and SHALL duck by about 6 dB for 400 ms when any cue plays that is marked `important` (win, lose, bonkHit).
3. THE ambient SHALL be controlled by a separate `ambience` setting in the same toggle menu, **default ON** (decision D35, which replaced D17's opt-in). Sound effects stay default ON after the first tap.
4. THE ambient SHALL crossfade to the other theme's bed over 600 ms when the scene theme changes (decision D28: audio follows `sceneThemeId`, not `themeId`), using Web Audio gain ramps.
5. THE loop SHALL be scheduled with a look-ahead scheduler (not a long chain of `setTimeout`) and SHALL stop cleanly on mute, hidden tab and dispose.
6. Melody notes and timings SHALL be pure data with tests (all notes within one scale, no overlapping beyond 3 voices).

### Requirement 6: Accessibility and safety

**User Story:** As any player, I want sound that never hurts or excludes.

#### Acceptance Criteria

1. THE game SHALL be fully playable without sound; no information SHALL be conveyed only by sound (all cues have visual counterparts already).
2. Sudden loudness SHALL be prevented: master compressor/limiter and the per-cue gain ceiling from requirement 2.5.
3. Sound SHALL never start before a user gesture and SHALL never autoplay on load.
4. Hidden tab SHALL suspend; returning SHALL resume only if the player had not muted.
5. SCREEN-reader users SHALL not hear duplicate announcements: audio SHALL not use `aria-live` and the toggle SHALL expose state through `aria-pressed`.
6. Volume SHALL be adjustable and mutable on every page state, including the winner banner.

### Requirement 7: Quality gates

#### Acceptance Criteria

1. `src/core/` SHALL be unchanged.
2. `npm run build`, `npm run lint` and `npm test` SHALL pass.
3. PURE modules (recipes, cue mapping, sound settings, melody data, polyphony/rate-limit logic) SHALL have Vitest tests in the node environment using a fake audio context; no browser audio is required in tests.
4. NO `any` types; DOM audio types come from the standard lib.
5. Manual checks in both browsers available (Chrome and Safari if possible): unlock on first tap, mute/unmute, theme switch sound and ambient crossfade, 10 rapid taps, hidden tab, reduced motion. Anything not checked SHALL be listed.

## Open questions (ask the owner; do not assume)

1. **Listening checks need the owner.** Synthesized sounds can only be judged by ear. At the end of task 2.4 and task 5.3, ask the owner to listen in both themes (on the device they will use) and give feedback on harshness, volume and mood ("cute, never scary"). Do not declare the sounds finished without that.
2. **UI event hooks.** If `Dock.tsx` or the drag code does not expose a clean place to trigger a sound (design section 6, item 4), ask the owner rather than adding a new event system.
3. **Sound toggle placement.** It sits next to `ThemeToggle` in the header. Decision D16 applies: if the header is crowded, both toggles go into a small menu; no need to ask again.
4. **Recorded sounds.** Everything is synthesized by decision. If the owner later wants recorded files for a cue, that is a new task (catalog entry kind `sample`); do not add audio files unprompted.
5. **Draw sound.** Decided (D29): a tie plays `lose`.
6. **Busy matches.** Decided (D30): keep the number of sounds; `peekMiss` becomes soft and relaxing, and `themeSwitch` quieter.
7. **Toggle size.** Decided (D31): `var(--touch)` is fine. The menu opens on a plain tap, with no long-press.
8. **Silent actions.** Decided (D32): they play `uiTap`.
9. **Volume steps.** Decided (D33): 0.25 / 0.5 / 0.8.
