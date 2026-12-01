/**
 * Connects the audio engine to the game, outside React (themed-audio design section 6). Started once from
 * `main.tsx`; returns a disposer.
 *
 *  1. Gestures: every `pointerdown` / `keydown` (capture) calls `engine.unlock()`. The first one creates the
 *     context; later ones resume it if the browser suspended it (Safari). `unlock` is cheap when running.
 *  2. Game effects: the same `published` subscription and seq guard as `EffectPlayer`: each seq plays once,
 *     `null` (reset, opponent change, belt edit) cancels pending sounds and forgets the numbering.
 *     Delays come from `cuesForEffect` (planEffect timings) and are scheduled with `start(when)`.
 *  3. Match end: `win` or `lose` once per `matchId`, when `playback` becomes `finished` (the winner banner's trigger).
 *  4. Theme (decision D28): follows the SCENE theme, so the sound changes with the visuals. The scene store is
 *     passed in by `main.tsx`, because `src/audio/` may not import `src/scene/` beyond `effects.ts`.
 *  5. Settings: the sound store drives mute, volume and ambience; unmuting plays one soft `uiTap` (requirement 4.6).
 *
 * `cancelPending()` is used everywhere, never `stopAll()`, so the ambience keeps playing (requirement 3.7).
 */
import type { SimulationState } from '../core';
import { TICK_MS, useGameStore } from '../store/useGameStore';
import type { ThemeId } from '../ui/theme/themes';
import { cuesForEffect } from './cueMap';
import type { AudioEngine } from './engineTypes';
import { gainOfLevel, useSoundStore } from './soundStore';
import type { SoundStore } from './soundStore';

type GameStoreApi = typeof useGameStore;

/** The scene theme, as a tiny readable/subscribable source. */
export interface SceneThemeSource {
  get(): ThemeId;
  /** Calls `listener` whenever the scene theme may have changed; returns an unsubscribe. */
  subscribe(listener: () => void): () => void;
}

export interface GestureTarget {
  addEventListener(type: 'pointerdown' | 'keydown', listener: () => void, options: { capture: boolean }): void;
  removeEventListener(type: 'pointerdown' | 'keydown', listener: () => void, options: { capture: boolean }): void;
}

export interface WiringDeps {
  readonly engine: AudioEngine;
  readonly sceneTheme: SceneThemeSource;
  readonly game?: GameStoreApi;
  readonly sound?: SoundStore;
  /** Where gestures are heard; `window` in the browser, null for none. */
  readonly gestures?: GestureTarget | null;
}

const GESTURES = ['pointerdown', 'keydown'] as const;

export const startAudioWiring = (deps: WiringDeps): (() => void) => {
  const { engine, sceneTheme } = deps;
  const game = deps.game ?? useGameStore;
  const sound = deps.sound ?? useSoundStore;
  const gestures = deps.gestures === undefined ? (typeof window === 'undefined' ? null : window) : deps.gestures;
  const cleanups: (() => void)[] = [];

  // 5. Settings first, so nothing plays at the wrong volume or while muted.
  const settings = sound.getState();
  engine.setVolume(gainOfLevel(settings.volume));
  engine.setMuted(settings.muted);
  engine.setAmbience(settings.ambience);
  cleanups.push(
    sound.subscribe(
      (s) => s.muted,
      (muted) => {
        engine.setMuted(muted);
        if (!muted) engine.play('uiTap');
      },
    ),
    sound.subscribe((s) => s.volume, (level) => engine.setVolume(gainOfLevel(level))),
    sound.subscribe((s) => s.ambience, (on) => engine.setAmbience(on)),
  );

  // 4. Theme.
  let theme = sceneTheme.get();
  engine.setTheme(theme);
  cleanups.push(
    sceneTheme.subscribe(() => {
      const next = sceneTheme.get();
      if (next === theme) return;
      theme = next;
      engine.setTheme(next);
      engine.play('themeSwitch');
    }),
  );

  // 1. Gestures.
  const unlock = (): void => engine.unlock();
  if (gestures) {
    for (const type of GESTURES) gestures.addEventListener(type, unlock, { capture: true });
    cleanups.push(() => {
      for (const type of GESTURES) gestures.removeEventListener(type, unlock, { capture: true });
    });
  }

  // 2. Game effects, with EffectPlayer's seq guard.
  let lastSeq = 0;
  let previous: SimulationState | null = null;
  cleanups.push(
    game.subscribe(
      (s) => s.published,
      (published) => {
        if (published === null) {
          engine.cancelPending();
          lastSeq = 0;
          previous = null;
          return;
        }
        if (published.seq === lastSeq) return;
        lastSeq = published.seq;
        const tickMs = TICK_MS[game.getState().speed];
        for (const { cue, delayMs } of cuesForEffect(published.effect, published.state, previous, tickMs)) {
          engine.play(cue, { delayMs });
        }
        previous = published.state;
      },
    ),
  );

  // A new match always starts with `published: null`, but cancel on the id too in case that ever changes.
  cleanups.push(game.subscribe((s) => s.matchId, () => engine.cancelPending()));

  // 3. Match end, once per match.
  let celebrated: number | null = null;
  const onFinish = (): void => {
    const state = game.getState();
    if (state.playback !== 'finished' || state.sim.winner === null || celebrated === state.matchId) return;
    celebrated = state.matchId;
    engine.play(state.sim.winner === 'PLAYER' ? 'win' : 'lose');
  };
  cleanups.push(game.subscribe((s) => s.playback, onFinish));
  onFinish();

  return () => {
    for (const cleanup of cleanups.splice(0)) cleanup();
    engine.cancelPending();
  };
};
