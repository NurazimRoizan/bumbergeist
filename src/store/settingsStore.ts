/**
 * The settings this game keeps of its own (home-and-settings requirement 5): the ambient light level. Theme and sound
 * stay in their own stores and keys (`bumbergeist.theme`, `bumbergeist.sound`); the settings sheet reads and writes
 * those stores directly.
 *
 * Saved as one JSON value under `bumbergeist.settings`: `{ "version": 1, "lightLevel": ... }`. Reading never throws.
 * Earlier builds also saved the last chosen level (`lastLevel`, D46 and D53); Play now continues the campaign (D96),
 * so that field is ignored when read and no longer written, and an old save still loads its light level.
 * Like the theme and sound stores, the store itself is pure; `persistSettings` saves changes.
 */
import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { createSafeStorage, getBrowserStorage } from './keyValueStorage';
import type { KeyValueStore } from './keyValueStorage';
import { DEFAULT_LIGHT_LEVEL, parseLightLevel } from './lightLevel';
import type { LightLevel } from './lightLevel';

export const SETTINGS_STORAGE_KEY = 'bumbergeist.settings';
export const SETTINGS_VERSION = 1;

export interface Settings {
  readonly lightLevel: LightLevel;
}

export const DEFAULT_SETTINGS: Settings = { lightLevel: DEFAULT_LIGHT_LEVEL };

/**
 * Turns whatever was saved into valid settings. Missing, unreadable, not an object, or a different version:
 * the defaults. Unknown fields (such as an old `lastLevel`) are ignored. Never throws.
 */
export const parseSettings = (raw: string | null): Settings => {
  if (raw === null) return DEFAULT_SETTINGS;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return DEFAULT_SETTINGS;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return DEFAULT_SETTINGS;
  const record = data as Record<string, unknown>;
  if (record.version !== SETTINGS_VERSION) return DEFAULT_SETTINGS;
  return { lightLevel: parseLightLevel(record.lightLevel) };
};

export const serializeSettings = (settings: Settings): string =>
  JSON.stringify({ version: SETTINGS_VERSION, lightLevel: settings.lightLevel });

export interface SettingsStorage {
  load(): Settings;
  /** True when written; false (never a throw) when it could not be. */
  save(settings: Settings): boolean;
}

/** Storage behind an injectable key-value store; the default is the browser's `localStorage` (or nothing). */
export const createSettingsStorage = (store: KeyValueStore | null | undefined = getBrowserStorage()): SettingsStorage => {
  const safe = createSafeStorage(store);
  return {
    load: () => parseSettings(safe.get(SETTINGS_STORAGE_KEY)),
    save: (settings) => safe.set(SETTINGS_STORAGE_KEY, serializeSettings(settings)),
  };
};

export interface SettingsState extends Settings {
  /** Unknown values become Normal, like on load. */
  setLightLevel(level: unknown): void;
  /** Back to the defaults, for Reset saved data. */
  resetSettings(): void;
}

export const createSettingsStore = (initial: Settings = DEFAULT_SETTINGS) =>
  create<SettingsState>()(
    subscribeWithSelector((set, get) => ({
      lightLevel: initial.lightLevel,
      setLightLevel(level) {
        const next = parseLightLevel(level);
        if (next !== get().lightLevel) set({ lightLevel: next });
      },
      resetSettings() {
        set({ ...DEFAULT_SETTINGS });
      },
    })),
  );

export type SettingsStore = ReturnType<typeof createSettingsStore>;

/** The app's settings, loaded from storage once at startup (defaults when missing or broken). */
export const useSettingsStore: SettingsStore = createSettingsStore(createSettingsStorage().load());

/** The plain settings of a store state. */
export const settingsOf = (state: Settings): Settings => ({ lightLevel: state.lightLevel });

/** Saves every change of the store; returns an unsubscribe. A failing write is ignored (never throws). */
export const persistSettings = (
  store: SettingsStore = useSettingsStore,
  storage: SettingsStorage = createSettingsStorage(),
): (() => void) =>
  store.subscribe(
    (state) => state,
    (state, previous) => {
      if (state.lightLevel === previous.lightLevel) return;
      storage.save(settingsOf(state));
    },
  );
