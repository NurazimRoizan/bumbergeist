import { DEFAULT_PEEK_PATIENCE, MAX_PEEK_PATIENCE, MIN_PEEK_PATIENCE } from '../core';
import { createSafeStorage, getBrowserStorage } from './keyValueStorage';
import type { KeyValueStore } from './keyValueStorage';

/**
 * The player's own Critter patience (peek-from-head requirement 3): how many Peek misses in a row it puts up with,
 * 1 to 16. Saved on the device and applied to every sandbox, campaign and daily match; tutorial lessons keep their
 * own. One plain integer under `chompchomp.patience` (the prefix means Reset saved data clears it). Never throws:
 * a missing, blocked or corrupt store gives the default, and a failed write returns false.
 */

export const PATIENCE_STORAGE_KEY = 'chompchomp.patience';

export const isValidPatience = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= MIN_PEEK_PATIENCE && value <= MAX_PEEK_PATIENCE;

/** A saved string becomes a whole number from 1 to 16; anything else (null, text, 0, 17, 2.5) is the default. */
export const parsePatience = (raw: string | null): number => {
  if (raw === null || !/^\d{1,2}$/.test(raw.trim())) return DEFAULT_PEEK_PATIENCE;
  const value = Number(raw.trim());
  return isValidPatience(value) ? value : DEFAULT_PEEK_PATIENCE;
};

export const serializePatience = (misses: number): string =>
  String(isValidPatience(misses) ? misses : DEFAULT_PEEK_PATIENCE);

export interface PatienceStorage {
  load(): number;
  /** True when written; false (never a throw) when it could not be. */
  save(misses: number): boolean;
}

export const createPatienceStorage = (
  store: KeyValueStore | null | undefined = getBrowserStorage(),
): PatienceStorage => {
  const safe = createSafeStorage(store);
  return {
    load: () => parsePatience(safe.get(PATIENCE_STORAGE_KEY)),
    save: (misses) => safe.set(PATIENCE_STORAGE_KEY, serializePatience(misses)),
  };
};
