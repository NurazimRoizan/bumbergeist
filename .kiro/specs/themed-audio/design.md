# Design: Themed Audio

## 1. Overview

A small synthesis engine plus data. Everything audible is described by **pure data recipes**; one thin class turns a recipe into Web Audio nodes. The wiring listens to the game store outside React. No audio files, no libraries.

```
src/audio/                      (new top-level folder; see note below)
  recipes.ts            pure: Recipe, Voice types
  catalog.ts            pure: CATALOG: Record<CueName, Record<ThemeId, Recipe>>
  melody.ts             pure: ambient melodies (notes, scale, bars) per theme
  cueMap.ts             pure: cuesForEffect(effect, ctx) -> ScheduledCue[]
  soundSettings.ts      pure + storage: { muted, volume, ambience } (injectable KeyValueStore)
  voiceLimiter.ts       pure: polyphony cap, steal-oldest, per-cue rate limit
  engine.ts             AudioEngine implementation over AudioContext
  engineTypes.ts        AudioEngine interface (for fakes)
  ambience.ts           look-ahead scheduler for the loop, crossfade
  wiring.ts             subscribes to useGameStore / themeStore / soundStore
  soundStore.ts         Zustand: muted, volume, ambience (UI state)
  fakeAudio.ts          test double (in src/audio/test-utils.ts)
src/ui/SoundToggle.tsx  header control
```

Folder note: the `structure` rule lists `core/ store/ scene/ ui/`. Audio is framework-agnostic synthesis plus a small store, so it fits none of them cleanly. **Decided (D7, confirmed by the owner): a new `src/audio/` folder.** `.kiro/steering/structure.md` has been updated to list it. `src/audio/` may import from `src/core/`, `src/store/` and `src/scene/effects.ts` (for `planEffect` timings); `src/core/` must not import from it.

## 2. Recipe model

```ts
export type Wave = 'sine' | 'triangle' | 'square' | 'sawtooth' | 'noise';

export interface Envelope {          // linear/exponential segments over time
  readonly points: readonly { t: number; v: number }[];  // t in seconds from voice start
  readonly curve: 'linear' | 'exp';
}

export interface Voice {
  readonly wave: Wave;
  readonly freq: Envelope;            // Hz over time (ignored for noise)
  readonly gain: Envelope;            // 0..1 over time
  readonly filter?: { type: 'lowpass' | 'bandpass' | 'highpass'; freq: Envelope; q: number };
  readonly delay: number;             // start offset within the cue, seconds
  readonly detune?: number;           // cents
}

export interface Recipe {
  readonly voices: readonly Voice[];  // 1..6
  readonly duration: number;          // seconds; must cover the last voice end
  readonly peak: number;              // declared peak 0..1 used by the loudness check
  readonly important?: boolean;       // ducks ambience
  readonly minGapMs?: number;         // rate limit override (default 40)
}
```

Analysis helpers (pure, tested): `recipeEnd(recipe)`, `recipePeak(recipe)` (max over voice gain envelope times voice count weighting), `pitchRange(recipe)`.

## 3. Catalog

Notes in Hz (C major pentatonic around C5 = 523.25 for light; A minor-ish pentatonic around A4 = 440 for dark, kept consonant). Concept table (details tuned by ear):

| Cue | Dark (Spooky Toybox) | Light (Bath Time) |
| --- | --- | --- |
| uiTap | music-box tick: sine 1318 Hz, 80 ms decay | marimba tick: triangle 880 Hz, 70 ms |
| stickerAdd | two rising celesta notes (E5, A5) | two rising plucks (C5, G5) |
| stickerRemove | one descending note + soft whoosh (filtered noise) | descending pluck + bubble pop |
| stickerDrop | wooden knock: lowpassed noise burst + sine 220 Hz | tiny splash: bandpass noise burst, 150 ms |
| undo | reverse-ish rising sweep, 200 ms | rubber squeak up |
| playStart | three quick rising notes (arpeggio) | three quick plucks (arpeggio) |
| pause | single lower note | single lower pluck |
| peek | quiet lantern "whoosh" + tick | sonar bloop: sine sweep 600 to 900 Hz with bubble tail |
| peekMiss | two soft descending notes ("hm?") | rubber squeak down |
| lock | short curious two-note "ooh" | quick bubble burst `!` |
| bonkHit | wooden "bonk" (sine 160 Hz drop + noise knock) + giggle blip | squeaky hammer: square 700 to 300 Hz squeak + pop |
| bonkMiss | airy swish | wet swish |
| clone | cute pop-up chime (three ascending sine notes) | bubble-pop pair |
| shell | soft cloth rustle (highpassed noise) + low sine hum | seashell clink (two bandpassed pings) |
| sleep | lullaby two-note fall | yawn-like slow fall |
| slide | quick patter (two short noise ticks) | quick squeak step |
| popOut | puff: noise burst lowpassed, fall | bubbles popping (3 staggered pops) |
| win | music-box fanfare, 6 notes ascending + sparkle | marimba fanfare, 6 notes + splash sparkle |
| lose | gentle descending 3-note "aww" (no minor stingers) | descending trombone-less "bwoop" with bubbles |
| themeSwitch | creaky door short + sparkle (to dark) | splash + bright chime (to light) |
| notAllowed | soft dull knock x2 | soft squeak x2 |

Rules for authors, enforced by tests: no frequency below 80 Hz or above 6 kHz in tonal voices; noise voices always carry a filter; gains <= 0.8; total gain across overlapping voices at any time <= 1.2 (the limiter handles the rest); cue duration limits from requirement 2.4.

## 4. Engine

```ts
export interface AudioEngine {
  unlock(): void;                       // call from a gesture
  play(cue: CueName, opts?: { delayMs?: number; important?: boolean }): void;
  setMuted(m: boolean): void;
  setVolume(v: number): void;
  setTheme(id: ThemeId): void;          // switches recipes and ambience
  setAmbience(on: boolean): void;
  stopAll(): void;                      // stops sfx and ambience
  cancelPending(): void;                // stops only sfx that are scheduled or playing (used on reset)
  dispose(): void;
}
```

Implementation details:
- `new AudioContext()` on first unlock; `ctx.resume()` if suspended.
- Graph: `voice nodes -> sfxGain -> compressor (threshold -18, ratio 8, attack 3 ms, release 120 ms) -> masterGain -> destination`; ambience: `-> ambienceGain -> masterGain`.
- `play`: look up `CATALOG[cue][theme]`, ask `voiceLimiter.accept(cue, now)`; for each voice create `OscillatorNode` (or `AudioBufferSourceNode` from a shared 1-second noise buffer for noise), `GainNode` (+ `BiquadFilterNode`); apply envelopes with `setValueAtTime` / `linearRampToValueAtTime` / `exponentialRampToValueAtTime` (exp ramps never go to 0: floor 0.0001); start at `now + delay`, stop at the voice end; on `ended` disconnect all nodes and decrement the voice counter.
- Pitch variation: `freq *= 1 + (rng() - 0.5) * 0.06`.
- Ducking: when `important`, ramp `ambienceGain` to `0.5x` over 40 ms and back over 400 ms.
- Visibility: `document.addEventListener('visibilitychange')` calls `ctx.suspend()` / `resume()` (if not muted).
- Fallback: if `AudioContext`/`webkitAudioContext` is missing, `createEngine` returns a no-op engine.

### Voice limiter (pure)
`voiceLimiter.ts`: `createVoiceLimiter({ maxVoices: 12, defaultGapMs: 40 })` with `accept(cue, nowMs): { ok: boolean; steal?: VoiceId }`, `register(id, cue)`, `release(id)`. Tests cover cap, steal-oldest-of-same-cue-first, per-cue gap, and release.

## 5. Ambient loop

`ambience.ts` uses a look-ahead scheduler: a 25 ms `setInterval` (cleared on stop) schedules notes up to 120 ms ahead using `ctx.currentTime`. A theme's loop is `melody.ts` data: `{ bpm, bars, notes: {step, midi, len, gain}[], scale }` using the same oscillator voice builder as cues (gain 0.06 max) and a pad/noise bed (lowpassed noise at 0.02). Crossfade: two ambience sub-buses (one per theme); on theme change the old one ramps to 0 over 600 ms and the new starts at 0 and ramps up.

Tests (pure): all melody notes belong to the declared pentatonic scale; at most 3 simultaneous notes; loop length equals `bars * beatsPerBar` steps; first and last note allow a smooth loop (no step > an octave jump).

## 6. Wiring

`wiring.ts` exports `startAudioWiring(engine)` returning a disposer, called from `main.tsx`:

1. First gesture: `window.addEventListener('pointerdown', unlockOnce, { once: true, capture: true })` and the same for `keydown`.
2. Game effects: `useGameStore.subscribe((s) => s.published, ...)` with the same seq guard and `previous` state handling as `EffectPlayer`; the mapping `cuesForEffect(effect, state, previous, tickMs)` returns `{ cue, delayMs }[]`, using `planEffect` for durations so hammer-fly delays match the visual (`bonkHit` at `fly`).
3. Pending timers: delayed cues are scheduled with `engine.play(cue, { delayMs })` which uses Web Audio `start(when)`, not `setTimeout`; a generation counter cancels cues scheduled before a reset by calling `engine.cancelPending()` (not `stopAll()`, which would also kill the ambience) when `published` becomes `null` or the match id changes.
4. UI events: `editorStore` has no sticker add/remove events (it only holds selection, caption, notice and undo), so the calls are made **explicitly from the existing action handlers** in `Dock.tsx` (add, remove, drop, undo, play/pause/step, not-allowed notice) through `getAudio().play(...)`. Read `Dock.tsx` and the drag code to find the exact handler for each; if a handler does not exist where expected, ask the owner rather than inventing a new event system.
5. Match end: subscribe to `playback === 'finished'` and play `win` or `lose` once per `matchId`.
6. Theme (decision D28): subscribe to `sceneThemeId` in `src/scene/sceneThemeStore.ts`, not `themeStore.themeId`. When it changes: `engine.setTheme(id)` (recipes and ambience crossfade), then `play('themeSwitch')`. This lands with the visual swap (about 160 ms after the tap, or at once under reduced motion).
7. Settings: `soundStore.subscribe` -> `engine.setMuted/setVolume/setAmbience`.

The engine singleton lives in `src/audio/index.ts` (`getAudio()`), created lazily; tests inject a fake through `setAudioForTests`.

## 7. UI

`SoundToggle` (decision D31 supersedes the long-press and chevron): a native button named "Sound" whose icon shows the state; a plain tap opens the menu (`SoundSettingsPanel`: Sound switch, 3 volume steps, Music switch). Original text, kept for history: native button, `aria-pressed={!muted}`, name "Sound", Phosphor `SpeakerHighIcon` / `SpeakerSlashIcon`, anime.js pulse on the icon ref. Long-press (500 ms, reusing `useLongPress`) or a small adjacent chevron opens a mini popover with 3 volume steps (radio group, arrow keys) and an Ambience switch; placement uses `placePopover`. Sits next to `ThemeToggle` with reserved space in the header.

Settings storage key `chompchomp.sound`, JSON `{ muted, volume: 0|1|2, ambience }` (defaults: `muted: false`, `volume: 1`, `ambience: true`, decision D35); invalid values fall back to defaults; the storage wrapper never throws (it reuses `createSafeStorage` from `src/store/keyValueStorage.ts`, created by theme-foundation task 1.5; do not write a second wrapper).

## 8. Testing plan

Node environment with `fakeAudio` (records created nodes, parameter automation calls and connect/disconnect pairs):

1. `recipes.test.ts`: structural validity (voices 1..6, durations cover envelopes, gains within [0, 0.8], frequency bounds, noise voices filtered, duration limits).
2. `catalog.test.ts`: every `CueName` has a recipe in both themes; peaks normalized within 6 dB; no recipe outside bounds.
3. `cueMap.test.ts`: effect to cue mapping and delays for each effect kind; speed scaling via `tickMs`.
4. `voiceLimiter.test.ts`: cap 12, steal oldest, rate gap, release.
5. `engine.test.ts` (fake context): no-op before unlock; play after unlock creates and disconnects nodes (counter returns to 0); mute stops voices; hidden suspends; dispose clears.
6. `soundSettings.test.ts`: defaults, round-trip, corrupt data, throwing storage.
7. `melody.test.ts`: scale membership, polyphony, loop length.
8. `wiring.test.ts`: with a fake engine and the real game store, publishing effects triggers the expected cues once per seq; reset cancels scheduled cues; `win` plays once per match.

## 9. Risks

| Risk | Mitigation |
| --- | --- |
| Synthesized sounds feel cheap | Recipes are data and each cue name can be backed by a recorded file later (`catalog` entry kind `sample`), same call sites |
| Safari quirks (`webkitAudioContext`, unlock) | Prefixed constructor fallback; unlock on the first `pointerdown` (capture); resume on every user gesture while suspended |
| Overlapping cues produce harshness | Compressor, voice cap, rate limit, per-recipe gain ceilings, pitch variation tests |
| Ambient annoys or tires the player | Very quiet, its own Music switch (default ON since D35, replacing D17's opt-in), ducks under important cues |
| New top-level folder breaks the structure rule | Decided (D7): `src/audio/` is added and `.kiro/steering/structure.md` already lists it |
