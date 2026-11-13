/**
 * A tiny wrapper that makes `localStorage` safe to use. Browsers can throw on access (Safari
 * private mode, blocked cookies) and on write (quota exceeded), and a game must never break
 * because a preference could not be saved. Pure and injectable, so it is tested in Vitest's
 * node environment with in-memory fakes. Shared by the theme store and, later, the sound
 * settings in `src/audio`.
 */

/** The subset of the Web Storage API that the game uses. `localStorage` satisfies it. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SafeStorage {
  /** The stored string, or null when missing, unreadable or there is no storage at all. */
  get(key: string): string | null;
  /** True when the value was written; false (never a throw) when it could not be. */
  set(key: string, value: string): boolean;
}

/** Wraps any store (or none) so that `get` and `set` never throw. */
export const createSafeStorage = (raw: KeyValueStore | null | undefined): SafeStorage => ({
  get(key) {
    if (!raw) return null;
    try {
      return raw.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    if (!raw) return false;
    try {
      raw.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
});

/**
 * The browser's `localStorage`, or null when it does not exist or even touching it throws
 * (some browsers raise a SecurityError just for reading the property).
 */
export const getBrowserStorage = (): KeyValueStore | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};
