/** Every key this game saves starts with this prefix (`bumbergeist.theme`, `bumbergeist.sound`, `bumbergeist.settings`). */
export const SAVED_DATA_PREFIX = 'bumbergeist.';

/** The subset of the Web Storage API the reset needs. `localStorage` satisfies it. */
export interface EnumerableStorage {
  readonly length: number;
  key(index: number): string | null;
  removeItem(key: string): void;
}

/**
 * The browser's `localStorage` for the reset, or null when it does not exist or even touching it throws.
 * (`getBrowserStorage` in `keyValueStorage.ts` is the get/set view of the same thing.)
 */
export const getBrowserEnumerableStorage = (): EnumerableStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

/**
 * Clears every `bumbergeist.` key and nothing else (home-and-settings requirement 4.3 to 4.5). It never throws:
 * a blocked or missing storage, a failing `key()` or a failing `removeItem` just means fewer keys were cleared.
 * Pass `null` (or `undefined`) for "no storage"; it then does nothing.
 *
 * This only clears what is saved. The stores that already hold values in memory (theme, sound, settings) are put
 * back to their defaults by the caller, and must not write them out again afterwards.
 *
 * @returns how many keys were removed.
 */
export function resetSavedData(storage: EnumerableStorage | null | undefined): number {
  if (!storage) return 0;

  // Collect first: removing while walking by index would skip keys, because the indexes shift.
  const ours: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key !== null && key.startsWith(SAVED_DATA_PREFIX)) ours.push(key);
    }
  } catch {
    return 0;
  }

  let removed = 0;
  for (const key of ours) {
    try {
      storage.removeItem(key);
      removed += 1;
    } catch {
      // Keep going: one stubborn key must not stop the others.
    }
  }
  return removed;
}
