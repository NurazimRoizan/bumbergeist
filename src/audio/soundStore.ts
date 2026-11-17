/**
 * The player's sound settings as a Zustand store (themed-audio design section 6 item 7). UI state only: the
 * header SoundToggle and, later, the settings sheet (home-and-settings spec) read and write it through this
 * API and never talk to the engine. The audio wiring subscribes to it and drives the engine; saving to
 * `localStorage` is `persistSoundSettings`, also started by the wiring, so the store itself stays pure.
 */
import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { DEFAULT_SOUND_SETTINGS, VOLUME_GAINS, createSoundSettingsStorage, isVolumeStep } from './soundSettings';
import type { SoundSettings, SoundSettingsStorage, VolumeStep } from './soundSettings';

export type { SoundSettings, VolumeStep };

export interface SoundState extends SoundSettings {
  setMuted(muted: boolean): void;
  toggleMuted(): void;
  setVolume(step: VolumeStep): void;
  setAmbience(on: boolean): void;
}

export const createSoundStore = (initial: SoundSettings = DEFAULT_SOUND_SETTINGS) =>
  create<SoundState>()(
    subscribeWithSelector((set, get) => ({
      muted: initial.muted,
      volume: initial.volume,
      ambience: initial.ambience,
      setMuted(muted) {
        if (muted !== get().muted) set({ muted });
      },
      toggleMuted() {
        set({ muted: !get().muted });
      },
      setVolume(step) {
        if (isVolumeStep(step) && step !== get().volume) set({ volume: step });
      },
      setAmbience(on) {
        if (on !== get().ambience) set({ ambience: on });
      },
    })),
  );

export type SoundStore = ReturnType<typeof createSoundStore>;

/** The app's sound settings, loaded from storage once at startup (defaults when missing or broken). */
export const useSoundStore: SoundStore = createSoundStore(createSoundSettingsStorage().load());

/** The plain settings of a store state. */
export const settingsOf = (state: SoundSettings): SoundSettings => ({
  muted: state.muted,
  volume: state.volume,
  ambience: state.ambience,
});

/** The master gain for a volume step. */
export const gainOfStep = (step: VolumeStep): number => VOLUME_GAINS[step];

/** Saves every change of the store; returns an unsubscribe. A failing write is ignored (never throws). */
export const persistSoundSettings = (
  store: SoundStore = useSoundStore,
  storage: SoundSettingsStorage = createSoundSettingsStorage(),
): (() => void) =>
  store.subscribe(
    (state) => state,
    (state, previous) => {
      if (state.muted === previous.muted && state.volume === previous.volume && state.ambience === previous.ambience) return;
      storage.save(settingsOf(state));
    },
  );
