import { describe, expect, it } from 'vitest';
import type { KeyValueStore } from '../store/keyValueStorage';
import {
  DEFAULT_SOUND_SETTINGS,
  SOUND_STORAGE_KEY,
  VOLUME_GAINS,
  createSoundSettingsStorage,
  parseSoundSettings,
  serializeSoundSettings,
} from './soundSettings';

const memory = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};

describe('defaults (decision D35)', () => {
  it('has effects on, medium volume, music on', () => {
    expect(DEFAULT_SOUND_SETTINGS).toEqual({ muted: false, volume: 1, ambience: true });
  });

  it('maps medium to the 0.5 master gain and keeps the steps in order', () => {
    expect(VOLUME_GAINS[1]).toBe(0.5);
    expect(VOLUME_GAINS[0]).toBeLessThan(VOLUME_GAINS[1]);
    expect(VOLUME_GAINS[1]).toBeLessThan(VOLUME_GAINS[2]);
  });
});

describe('parseSoundSettings', () => {
  it('returns defaults for missing and corrupt data', () => {
    for (const raw of [null, '', 'nope', '{', 'null', '42', '"x"', '[]']) {
      expect(parseSoundSettings(raw)).toEqual(DEFAULT_SOUND_SETTINGS);
    }
  });

  it('round-trips valid settings', () => {
    const settings = { muted: true, volume: 2, ambience: true } as const;
    expect(parseSoundSettings(serializeSoundSettings(settings))).toEqual(settings);
  });

  it('falls back per field and keeps the good ones', () => {
    expect(parseSoundSettings('{"muted":true,"volume":7,"ambience":"yes"}')).toEqual({
      muted: true,
      volume: 1,
      ambience: true,
    });
    expect(parseSoundSettings('{"volume":1.5}').volume).toBe(1);
  });
});

describe('createSoundSettingsStorage', () => {
  it('loads defaults from an empty store and saves under the documented key', () => {
    const store = memory();
    const storage = createSoundSettingsStorage(store);
    expect(storage.load()).toEqual(DEFAULT_SOUND_SETTINGS);
    expect(storage.save({ muted: true, volume: 0, ambience: false })).toBe(true);
    expect(JSON.parse(store.data.get(SOUND_STORAGE_KEY) ?? 'null')).toEqual({ muted: true, volume: 0, ambience: false });
    expect(storage.load()).toEqual({ muted: true, volume: 0, ambience: false });
  });

  it('never throws when the storage throws', () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    const storage = createSoundSettingsStorage(broken);
    expect(storage.load()).toEqual(DEFAULT_SOUND_SETTINGS);
    expect(storage.save(DEFAULT_SOUND_SETTINGS)).toBe(false);
  });

  it('works with no storage at all', () => {
    const storage = createSoundSettingsStorage(null);
    expect(storage.load()).toEqual(DEFAULT_SOUND_SETTINGS);
    expect(storage.save(DEFAULT_SOUND_SETTINGS)).toBe(false);
  });
});
