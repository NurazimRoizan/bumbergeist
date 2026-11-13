import { describe, expect, it } from 'vitest';
import { createSafeStorage, getBrowserStorage } from './keyValueStorage';
import type { KeyValueStore } from './keyValueStorage';

const memoryStore = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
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
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
});

describe('createSafeStorage', () => {
  it('round-trips a value', () => {
    const storage = createSafeStorage(memoryStore());
    expect(storage.set('k', 'v')).toBe(true);
    expect(storage.get('k')).toBe('v');
  });

  it('returns null for a missing key', () => {
    expect(createSafeStorage(memoryStore()).get('missing')).toBeNull();
  });

  it('never throws when reading or writing throws', () => {
    const storage = createSafeStorage(throwingStore());
    expect(() => storage.get('k')).not.toThrow();
    expect(storage.get('k')).toBeNull();
    expect(() => storage.set('k', 'v')).not.toThrow();
    expect(storage.set('k', 'v')).toBe(false);
  });

  it('degrades to a no-op when there is no storage at all', () => {
    for (const none of [null, undefined]) {
      const storage = createSafeStorage(none);
      expect(storage.get('k')).toBeNull();
      expect(storage.set('k', 'v')).toBe(false);
    }
  });
});

describe('getBrowserStorage', () => {
  it('never throws, and returns null or a usable store', () => {
    expect(() => getBrowserStorage()).not.toThrow();
    const store = getBrowserStorage();
    if (store !== null) {
      expect(typeof store.getItem).toBe('function');
      expect(typeof store.setItem).toBe('function');
    }
  });
});
