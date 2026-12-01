import { describe, expect, it } from 'vitest';
import type { SoundSettings, SoundSettingsStorage } from './soundSettings';
import { DEFAULT_SOUND_SETTINGS } from './soundSettings';
import { createSoundStore, persistSoundSettings } from './soundStore';

const memoryStorage = (): SoundSettingsStorage & { saved: SoundSettings[] } => {
  const saved: SoundSettings[] = [];
  return { saved, load: () => DEFAULT_SOUND_SETTINGS, save: (s) => (saved.push(s), true) };
};

describe('sound store', () => {
  it('starts from the given settings and changes them', () => {
    const store = createSoundStore({ muted: true, volume: 0, ambience: true });
    store.getState().toggleMuted();
    store.getState().setVolume(0.9);
    store.getState().setAmbience(false);
    expect(store.getState()).toMatchObject({ muted: false, volume: 0.9, ambience: false });
  });

  it('ignores a volume outside 0 to 1', () => {
    const store = createSoundStore();
    store.getState().setVolume(5);
    store.getState().setVolume(Number.NaN);
    expect(store.getState().volume).toBe(0.5);
  });

  it('persists each real change, and nothing else', () => {
    const store = createSoundStore();
    const storage = memoryStorage();
    const stop = persistSoundSettings(store, storage);
    store.getState().setMuted(false); // no change
    store.getState().setMuted(true);
    store.getState().setVolume(0.9);
    stop();
    store.getState().setAmbience(true);
    expect(storage.saved).toEqual([
      { muted: true, volume: 0.5, ambience: true },
      { muted: true, volume: 0.9, ambience: true },
    ]);
  });
});
