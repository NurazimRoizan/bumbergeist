import { describe, expect, it } from 'vitest';
import { OPPONENT_PRESETS } from '../core';
import type { KeyValueStore } from './keyValueStorage';
import {
  createSettingsStorage,
  createSettingsStore,
  DEFAULT_SETTINGS,
  isLevelId,
  LEVEL_IDS,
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

describe('LEVEL_IDS', () => {
  it('matches the core presets and leaves out the Custom Sandbox (D53)', () => {
    expect([...LEVEL_IDS]).toEqual(OPPONENT_PRESETS.map((p) => `L${p.level}`));
  });

  it('isLevelId accepts exactly those', () => {
    for (const id of LEVEL_IDS) expect(isLevelId(id)).toBe(true);
    for (const bad of ['L0', 'L5', 'CUSTOM', 'custom', '', null, undefined, 1]) expect(isLevelId(bad)).toBe(false);
  });
});

describe('parseSettings', () => {
  it('gives the defaults when nothing is saved: Normal light, no last level (D46: Level 1 then)', () => {
    expect(parseSettings(null)).toEqual({ lightLevel: 'normal', lastLevel: null });
    expect(DEFAULT_SETTINGS).toEqual({ lightLevel: 'normal', lastLevel: null });
  });

  it('reads a valid value', () => {
    expect(parseSettings(saved({ version: 1, lightLevel: 'bright', lastLevel: 'L3' }))).toEqual({
      lightLevel: 'bright',
      lastLevel: 'L3',
    });
    // A sandbox saved by an earlier build is dropped, not kept (D53).
    expect(parseSettings(saved({ version: 1, lightLevel: 'dim', lastLevel: 'CUSTOM' }))).toEqual({
      lightLevel: 'dim',
      lastLevel: null,
    });
  });

  it.each(['', 'not json', '{', 'null', '5', '"dim"', '[]', 'true'])('falls back to the defaults for %j', (raw) => {
    expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS);
  });

  it('falls back to the defaults for another or a missing version', () => {
    expect(parseSettings(saved({ version: 2, lightLevel: 'bright', lastLevel: 'L2' }))).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(saved({ lightLevel: 'bright', lastLevel: 'L2' }))).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(saved({ version: '1', lightLevel: 'bright' }))).toEqual(DEFAULT_SETTINGS);
  });

  it('a bad lightLevel does not throw away a good lastLevel', () => {
    expect(parseSettings(saved({ version: 1, lightLevel: 'blinding', lastLevel: 'L4' }))).toEqual({
      lightLevel: 'normal',
      lastLevel: 'L4',
    });
  });

  it('a bad lastLevel does not throw away a good lightLevel', () => {
    for (const lastLevel of ['L9', 3, {}, 'custom']) {
      expect(parseSettings(saved({ version: 1, lightLevel: 'dim', lastLevel }))).toEqual({
        lightLevel: 'dim',
        lastLevel: null,
      });
    }
  });

  it('ignores unknown extra fields', () => {
    expect(parseSettings(saved({ version: 1, lightLevel: 'dim', lastLevel: 'L1', extra: 1 }))).toEqual({
      lightLevel: 'dim',
      lastLevel: 'L1',
    });
  });
});

describe('serializeSettings', () => {
  it('round-trips through parseSettings', () => {
    for (const lightLevel of ['dim', 'normal', 'bright'] as const) {
      for (const lastLevel of [...LEVEL_IDS, null]) {
        const settings = { lightLevel, lastLevel };
        expect(parseSettings(serializeSettings(settings))).toEqual(settings);
      }
    }
  });

  it('writes the version', () => {
    expect(JSON.parse(serializeSettings(DEFAULT_SETTINGS))).toMatchObject({ version: 1 });
  });
});

describe('createSettingsStorage', () => {
  it('loads the defaults from an empty store', () => {
    expect(createSettingsStorage(memory()).load()).toEqual(DEFAULT_SETTINGS);
  });

  it('saves under chompchomp.settings and loads it back', () => {
    const raw = memory();
    const storage = createSettingsStorage(raw);
    expect(storage.save({ lightLevel: 'dim', lastLevel: 'L2' })).toBe(true);
    expect(raw.data.has('chompchomp.settings')).toBe(true);
    expect(SETTINGS_STORAGE_KEY).toBe('chompchomp.settings');
    expect(createSettingsStorage(raw).load()).toEqual({ lightLevel: 'dim', lastLevel: 'L2' });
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
    const store = createSettingsStore({ lightLevel: 'bright', lastLevel: 'L2' });
    expect(store.getState()).toMatchObject({ lightLevel: 'bright', lastLevel: 'L2' });
  });

  it('setLightLevel changes the level and turns unknown values into normal', () => {
    const store = createSettingsStore();
    store.getState().setLightLevel('dim');
    expect(store.getState().lightLevel).toBe('dim');
    store.getState().setLightLevel('nonsense');
    expect(store.getState().lightLevel).toBe('normal');
  });

  it('setLastLevel stores valid ids, ignores unknown ones and can forget', () => {
    const store = createSettingsStore();
    store.getState().setLastLevel('L3');
    expect(store.getState().lastLevel).toBe('L3');
    store.getState().setLastLevel('L9' as never);
    store.getState().setLastLevel('CUSTOM' as never);
    expect(store.getState().lastLevel).toBe('L3');
    store.getState().setLastLevel(null);
    expect(store.getState().lastLevel).toBeNull();
  });

  it('notifies only on a real change', () => {
    const store = createSettingsStore();
    let calls = 0;
    store.subscribe(() => calls++);
    store.getState().setLightLevel('normal');
    store.getState().setLastLevel(null);
    expect(calls).toBe(0);
    store.getState().setLightLevel('dim');
    expect(calls).toBe(1);
  });

  it('resetSettings goes back to the defaults', () => {
    const store = createSettingsStore({ lightLevel: 'dim', lastLevel: 'L4' });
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
    expect(parseSettings(raw.data.get('chompchomp.settings') ?? null)).toEqual({ lightLevel: 'bright', lastLevel: null });
    store.getState().setLastLevel('L2');
    expect(parseSettings(raw.data.get('chompchomp.settings') ?? null)).toEqual({ lightLevel: 'bright', lastLevel: 'L2' });
    stop();
    store.getState().setLightLevel('dim');
    expect(parseSettings(raw.data.get('chompchomp.settings') ?? null).lightLevel).toBe('bright');
  });

  it('does not throw when the write fails', () => {
    const store = createSettingsStore();
    persistSettings(store, createSettingsStorage(null));
    expect(() => store.getState().setLightLevel('dim')).not.toThrow();
  });
});
