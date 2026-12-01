import { describe, expect, it } from 'vitest';
import { resetSavedData, SAVED_DATA_PREFIX } from './resetSavedData';
import type { EnumerableStorage } from './resetSavedData';

/** An in-memory Web Storage with a few switches for failure cases. */
function fakeStorage(initial: Record<string, string>, options: { failRemove?: string; failKey?: boolean } = {}) {
  const data = new Map(Object.entries(initial));
  const storage: EnumerableStorage = {
    get length() {
      return data.size;
    },
    key(index) {
      if (options.failKey) throw new Error('blocked');
      return [...data.keys()][index] ?? null;
    },
    removeItem(key) {
      if (key === options.failRemove) throw new Error('stuck');
      data.delete(key);
    },
  };
  return { storage, data };
}

describe('resetSavedData', () => {
  it('uses the bumbergeist. prefix', () => {
    expect(SAVED_DATA_PREFIX).toBe('bumbergeist.');
  });

  it('removes every bumbergeist. key', () => {
    const { storage, data } = fakeStorage({
      'bumbergeist.theme': 'bath-light',
      'bumbergeist.sound': '{}',
      'bumbergeist.settings': '{}',
    });
    expect(resetSavedData(storage)).toBe(3);
    expect(data.size).toBe(0);
  });

  it('removes all of them even though the indexes shift while removing', () => {
    const initial: Record<string, string> = {};
    for (let i = 0; i < 20; i++) initial[`bumbergeist.k${i}`] = 'x';
    const { storage, data } = fakeStorage(initial);
    expect(resetSavedData(storage)).toBe(20);
    expect(data.size).toBe(0);
  });

  it('leaves other keys alone, including look-alikes', () => {
    const { storage, data } = fakeStorage({
      'bumbergeist.theme': 'x',
      other: '1',
      bumbergeist: '2',
      'Bumbergeist.theme': '3',
      'xbumbergeist.theme': '4',
      'bumbergeistx.theme': '5',
    });
    expect(resetSavedData(storage)).toBe(1);
    expect([...data.keys()].sort()).toEqual(['Bumbergeist.theme', 'bumbergeist', 'bumbergeistx.theme', 'other', 'xbumbergeist.theme']);
  });

  it('does nothing and does not throw with no storage', () => {
    expect(resetSavedData(null)).toBe(0);
    expect(resetSavedData(undefined)).toBe(0);
  });

  it('does nothing on an empty storage', () => {
    expect(resetSavedData(fakeStorage({}).storage)).toBe(0);
  });

  it('does not throw when the storage cannot be read, and clears nothing', () => {
    const { storage, data } = fakeStorage({ 'bumbergeist.theme': 'x' }, { failKey: true });
    expect(() => resetSavedData(storage)).not.toThrow();
    expect(data.size).toBe(1);
  });

  it('does not throw when one key cannot be removed, and still clears the others', () => {
    const { storage, data } = fakeStorage(
      { 'bumbergeist.a': '1', 'bumbergeist.b': '2', 'bumbergeist.c': '3' },
      { failRemove: 'bumbergeist.b' },
    );
    expect(resetSavedData(storage)).toBe(2);
    expect([...data.keys()]).toEqual(['bumbergeist.b']);
  });

  it('does not throw when reading the length throws', () => {
    const storage: EnumerableStorage = {
      get length(): number {
        throw new Error('blocked');
      },
      key: () => null,
      removeItem: () => undefined,
    };
    expect(resetSavedData(storage)).toBe(0);
  });
});
