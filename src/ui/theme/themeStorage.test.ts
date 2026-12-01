import { describe, expect, it } from 'vitest';
import { createSafeStorage } from '../../store/keyValueStorage';
import type { KeyValueStore } from '../../store/keyValueStorage';
import { THEME_STORAGE_KEY, loadTheme, saveTheme } from './themeStorage';

const memoryStore = (initial: Record<string, string> = {}): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
};

const throwingStore = (): KeyValueStore => ({
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('quota');
  },
});

describe('theme storage', () => {
  it('uses the documented key', () => {
    expect(THEME_STORAGE_KEY).toBe('bumbergeist.theme');
  });

  it('round-trips each theme', () => {
    const raw = memoryStore();
    const storage = createSafeStorage(raw);
    expect(saveTheme(storage, 'bath-light')).toBe(true);
    expect(raw.data.get('bumbergeist.theme')).toBe('bath-light');
    expect(loadTheme(storage)).toBe('bath-light');
    saveTheme(storage, 'spooky-dark');
    expect(loadTheme(storage)).toBe('spooky-dark');
  });

  it('loads null when nothing is saved', () => {
    expect(loadTheme(createSafeStorage(memoryStore()))).toBeNull();
  });

  it('loads null for a corrupt saved value', () => {
    expect(loadTheme(createSafeStorage(memoryStore({ 'bumbergeist.theme': 'purple' })))).toBeNull();
    expect(loadTheme(createSafeStorage(memoryStore({ 'bumbergeist.theme': '' })))).toBeNull();
  });

  it('never throws when the browser blocks reading or writing', () => {
    const storage = createSafeStorage(throwingStore());
    expect(() => loadTheme(storage)).not.toThrow();
    expect(loadTheme(storage)).toBeNull();
    expect(() => saveTheme(storage, 'bath-light')).not.toThrow();
    expect(saveTheme(storage, 'bath-light')).toBe(false);
  });

  it('works with no storage at all', () => {
    const storage = createSafeStorage(null);
    expect(loadTheme(storage)).toBeNull();
    expect(saveTheme(storage, 'spooky-dark')).toBe(false);
  });
});
