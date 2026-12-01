import { describe, expect, it } from 'vitest';
import type { KeyValueStore } from '../store/keyValueStorage';
import {
  DEFAULT_SOUND_SETTINGS,
  SOUND_STORAGE_KEY,
  MAX_GAIN,
  gainOfLevel,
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
    expect(DEFAULT_SOUND_SETTINGS).toEqual({ muted: false, volume: 0.5, ambience: true });
  });

  it('maps the middle of the slider to the 0.5 master gain, with silence at 0 and the maximum at 1', () => {
    expect(gainOfLevel(0.5)).toBeCloseTo(0.5, 10);
    expect(gainOfLevel(0)).toBe(0);
    expect(gainOfLevel(1)).toBeCloseTo(MAX_GAIN, 10);
    expect(gainOfLevel(0.25)).toBeLessThan(gainOfLevel(0.75));
    expect(gainOfLevel(7)).toBeCloseTo(MAX_GAIN, 10);
  });
});

describe('parseSoundSettings', () => {
  it('returns defaults for missing and corrupt data', () => {
    for (const raw of [null, '', 'nope', '{', 'null', '42', '"x"', '[]']) {
      expect(parseSoundSettings(raw)).toEqual(DEFAULT_SOUND_SETTINGS);
    }
  });

  it('round-trips valid settings', () => {
    const settings = { muted: true, volume: 0.8, ambience: true } as const;
    expect(parseSoundSettings(serializeSoundSettings(settings))).toEqual(settings);
  });

  it('falls back per field and keeps the good ones', () => {
    expect(parseSoundSettings('{\"muted\":true,\"level\":7,\"ambience\":\"yes\"}')).toEqual({ muted: true, volume: 0.5, ambience: true });
    expect(parseSoundSettings('{\"level\":0.25}').volume).toBe(0.25);
  });

  it('reads the three steps older versions saved, by the gain they had', () => {
    expect(gainOfLevel(parseSoundSettings('{\"volume\":0}').volume)).toBeCloseTo(0.25, 10);
    expect(parseSoundSettings('{\"volume\":1}').volume).toBeCloseTo(0.5, 10);
    expect(gainOfLevel(parseSoundSettings('{\"volume\":2}').volume)).toBeCloseTo(0.8, 10);
    expect(parseSoundSettings('{\"volume\":7}').volume).toBe(0.5);
  });
});

describe('createSoundSettingsStorage', () => {
  it('loads defaults from an empty store and saves under the documented key', () => {
    const store = memory();
    const storage = createSoundSettingsStorage(store);
    expect(storage.load()).toEqual(DEFAULT_SOUND_SETTINGS);
    expect(storage.save({ muted: true, volume: 0.3, ambience: false })).toBe(true);
    expect(JSON.parse(store.data.get(SOUND_STORAGE_KEY) ?? 'null')).toEqual({ muted: true, level: 0.3, ambience: false });
    expect(storage.load()).toEqual({ muted: true, volume: 0.3, ambience: false });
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
