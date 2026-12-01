import { describe, expect, it } from 'vitest';
import type { KeyValueStore } from './keyValueStorage';
import {
  createSettingsStorage,
  createSettingsStore,
  DEFAULT_SETTINGS,
  parseSettings,
  persistSettings,
  serializeSettings,
  SETTINGS_STORAGE_KEY,
} from './settingsStore';

const memory = (initial: Record<string, string> = {}): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
};

const saved = (value: unknown): string => JSON.stringify(value);

describe('parseSettings', () => {
  it('gives the defaults when nothing is saved: Normal light', () => {
    expect(parseSettings(null)).toEqual({ lightLevel: 'normal' });
    expect(DEFAULT_SETTINGS).toEqual({ lightLevel: 'normal' });
  });

  it('reads a valid value', () => {
    expect(parseSettings(saved({ version: 1, lightLevel: 'bright' }))).toEqual({ lightLevel: 'bright' });
  });

  it('still loads a save from an earlier build that has the old lastLevel field (D96)', () => {
    expect(parseSettings(saved({ version: 1, lightLevel: 'dim', lastLevel: 'L3' }))).toEqual({ lightLevel: 'dim' });
    expect(parseSettings(saved({ version: 1, lightLevel: 'bright', lastLevel: 'CUSTOM' }))).toEqual({ lightLevel: 'bright' });
  });

  it.each(['', 'not json', '{', 'null', '5', '"dim"', '[]', 'true'])('falls back to the defaults for %j', (raw) => {
    expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS);
  });

  it('falls back to the defaults for another or a missing version', () => {
    expect(parseSettings(saved({ version: 2, lightLevel: 'bright' }))).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(saved({ lightLevel: 'bright' }))).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(saved({ version: '1', lightLevel: 'bright' }))).toEqual(DEFAULT_SETTINGS);
  });

  it('turns a bad lightLevel into Normal', () => {
    expect(parseSettings(saved({ version: 1, lightLevel: 'blinding' }))).toEqual({ lightLevel: 'normal' });
  });

  it('ignores unknown extra fields', () => {
    expect(parseSettings(saved({ version: 1, lightLevel: 'dim', extra: 1 }))).toEqual({ lightLevel: 'dim' });
  });
});

describe('serializeSettings', () => {
  it('round-trips through parseSettings', () => {
    for (const lightLevel of ['dim', 'normal', 'bright'] as const) {
      expect(parseSettings(serializeSettings({ lightLevel }))).toEqual({ lightLevel });
    }
  });

  it('writes the version and no lastLevel', () => {
    const json = JSON.parse(serializeSettings(DEFAULT_SETTINGS)) as Record<string, unknown>;
    expect(json).toEqual({ version: 1, lightLevel: 'normal' });
  });
});

describe('createSettingsStorage', () => {
  it('loads the defaults from an empty store', () => {
    expect(createSettingsStorage(memory()).load()).toEqual(DEFAULT_SETTINGS);
  });

  it('saves under bumbergeist.settings and loads it back', () => {
    const raw = memory();
    const storage = createSettingsStorage(raw);
    expect(storage.save({ lightLevel: 'dim' })).toBe(true);
    expect(raw.data.has('bumbergeist.settings')).toBe(true);
    expect(SETTINGS_STORAGE_KEY).toBe('bumbergeist.settings');
    expect(createSettingsStorage(raw).load()).toEqual({ lightLevel: 'dim' });
  });

  it('never throws when the storage is missing or blocked', () => {
    expect(createSettingsStorage(null).load()).toEqual(DEFAULT_SETTINGS);
    expect(createSettingsStorage(null).save(DEFAULT_SETTINGS)).toBe(false);
    const blocked: KeyValueStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    const storage = createSettingsStorage(blocked);
    expect(storage.load()).toEqual(DEFAULT_SETTINGS);
    expect(storage.save(DEFAULT_SETTINGS)).toBe(false);
  });
});

describe('createSettingsStore', () => {
  it('starts from the given settings', () => {
    const store = createSettingsStore({ lightLevel: 'bright' });
    expect(store.getState()).toMatchObject({ lightLevel: 'bright' });
  });

  it('setLightLevel changes the level and turns unknown values into normal', () => {
    const store = createSettingsStore();
    store.getState().setLightLevel('dim');
    expect(store.getState().lightLevel).toBe('dim');
    store.getState().setLightLevel('nonsense');
    expect(store.getState().lightLevel).toBe('normal');
  });

  it('notifies only on a real change', () => {
    const store = createSettingsStore();
    let calls = 0;
    store.subscribe(() => calls++);
    store.getState().setLightLevel('normal');
    expect(calls).toBe(0);
    store.getState().setLightLevel('dim');
    expect(calls).toBe(1);
  });

  it('resetSettings goes back to the defaults', () => {
    const store = createSettingsStore({ lightLevel: 'dim' });
    store.getState().resetSettings();
    expect(store.getState()).toMatchObject(DEFAULT_SETTINGS);
  });
});

describe('persistSettings', () => {
  it('saves each change and not an unchanged state', () => {
    const raw = memory();
    const store = createSettingsStore();
    const stop = persistSettings(store, createSettingsStorage(raw));
    expect(raw.data.size).toBe(0);
    store.getState().setLightLevel('bright');
    expect(parseSettings(raw.data.get('bumbergeist.settings') ?? null)).toEqual({ lightLevel: 'bright' });
    stop();
    store.getState().setLightLevel('dim');
    expect(parseSettings(raw.data.get('bumbergeist.settings') ?? null).lightLevel).toBe('bright');
  });

  it('does not throw when the write fails', () => {
    const store = createSettingsStore();
    persistSettings(store, createSettingsStorage(null));
    expect(() => store.getState().setLightLevel('dim')).not.toThrow();
  });
});
