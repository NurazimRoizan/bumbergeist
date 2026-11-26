import { describe, expect, it } from 'vitest';
import type { KeyValueStore } from './keyValueStorage';
import {
  PATIENCE_STORAGE_KEY,
  createPatienceStorage,
  isValidPatience,
  parsePatience,
  serializePatience,
} from './patiencePreference';

const memory = (initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } => {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
};

describe('parsePatience', () => {
  it('reads whole numbers from 1 to 16', () => {
    for (let n = 1; n <= 16; n++) expect(parsePatience(String(n))).toBe(n);
  });

  it('gives the default 8 for missing or bad data', () => {
    for (const bad of [null, '', 'abc', '0', '17', '-3', '2.5', '1e1', '{"a":1}', 'NaN', '008x']) {
      expect(parsePatience(bad)).toBe(8);
    }
  });
});

describe('serializePatience', () => {
  it('round-trips valid values and writes the default for invalid ones', () => {
    expect(parsePatience(serializePatience(3))).toBe(3);
    expect(serializePatience(0)).toBe('8');
    expect(serializePatience(99)).toBe('8');
    expect(serializePatience(Number.NaN)).toBe('8');
  });

  it('isValidPatience rejects non-integers and out-of-range numbers', () => {
    expect(isValidPatience(1)).toBe(true);
    expect(isValidPatience(16)).toBe(true);
    expect(isValidPatience(0)).toBe(false);
    expect(isValidPatience(17)).toBe(false);
    expect(isValidPatience(1.5)).toBe(false);
    expect(isValidPatience('8')).toBe(false);
  });
});

describe('createPatienceStorage', () => {
  it('saves under chompchomp.patience and loads it back', () => {
    const store = memory();
    const storage = createPatienceStorage(store);
    expect(storage.load()).toBe(8);
    expect(storage.save(5)).toBe(true);
    expect(store.data[PATIENCE_STORAGE_KEY]).toBe('5');
    expect(createPatienceStorage(store).load()).toBe(5);
  });

  it('loads the default from a corrupt value', () => {
    expect(createPatienceStorage(memory({ [PATIENCE_STORAGE_KEY]: 'lots' })).load()).toBe(8);
  });

  it('never throws without storage, on a blocked read or on a full disk', () => {
    expect(createPatienceStorage(null).load()).toBe(8);
    expect(createPatienceStorage(null).save(4)).toBe(false);
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(createPatienceStorage(broken).load()).toBe(8);
    expect(createPatienceStorage(broken).save(4)).toBe(false);
  });
});
