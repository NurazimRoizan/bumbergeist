import { describe, expect, it } from 'vitest';
import type { KeyValueStore } from '../store/keyValueStorage';
import { resetSavedData } from '../store/resetSavedData';
import { levelById } from './levels';
import { EMPTY_PROGRESS, recordResult } from './progress';
import { PROGRESS_STORAGE_KEY, createProgressStorage } from './progressStorage';

const memory = () => {
  const data = new Map<string, string>();
  const store: KeyValueStore & { readonly length: number; key(i: number): string | null; removeItem(k: string): void } = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    key: (i) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  };
  return { data, store };
};

const WON = recordResult(EMPTY_PROGRESS, levelById('C1-1')!, {
  winner: 'PLAYER',
  reason: 'KNOCKOUT',
  rounds: 10,
  belt: [{ type: 'PEEK_HOP', direction: 'DOWN' }, { type: 'BONK_HAMMER', direction: 'UP' }],
});

describe('progress storage', () => {
  it('uses a bumbergeist. key', () => {
    expect(PROGRESS_STORAGE_KEY).toBe('bumbergeist.progress');
  });

  it('saves and loads', () => {
    const { store } = memory();
    const storage = createProgressStorage(store);
    expect(storage.load()).toEqual(EMPTY_PROGRESS);
    expect(storage.save(WON)).toBe(true);
    expect(createProgressStorage(store).load()).toEqual(WON);
  });

  it('never throws: no storage, a throwing storage, corrupt data', () => {
    expect(createProgressStorage(null).load()).toEqual(EMPTY_PROGRESS);
    expect(createProgressStorage(null).save(WON)).toBe(false);
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(createProgressStorage(broken).load()).toEqual(EMPTY_PROGRESS);
    expect(createProgressStorage(broken).save(WON)).toBe(false);
    const { store, data } = memory();
    data.set(PROGRESS_STORAGE_KEY, '{oops');
    expect(createProgressStorage(store).load()).toEqual(EMPTY_PROGRESS);
  });

  it('is cleared by Reset saved data (requirement 5.7)', () => {
    const { store, data } = memory();
    createProgressStorage(store).save(WON);
    data.set('other.app', 'keep');
    resetSavedData(store);
    expect(data.has(PROGRESS_STORAGE_KEY)).toBe(false);
    expect(data.get('other.app')).toBe('keep');
    expect(createProgressStorage(store).load()).toEqual(EMPTY_PROGRESS);
  });
});
