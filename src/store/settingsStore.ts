/**
 * The settings this game keeps of its own (home-and-settings requirement 5): the ambient light level and the
 * last chosen level (D46, D53: the four levels only). Theme and sound stay in their own stores and keys (`chompchomp.theme`,
 * `chompchomp.sound`); the settings sheet reads and writes those stores directly.
 *
 * Saved as one JSON value under `chompchomp.settings`: `{ "version": 1, "lightLevel": ..., "lastLevel": ... }`.
 * Reading never throws, and every field is validated on its own, so a bad `lightLevel` does not throw away a
 * good `lastLevel`. Like the theme and sound stores, the store itself is pure; `persistSettings` saves changes.
 */
import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { createSafeStorage, getBrowserStorage } from './keyValueStorage';
import type { KeyValueStore } from './keyValueStorage';
import { DEFAULT_LIGHT_LEVEL, parseLightLevel } from './lightLevel';
import type { LightLevel } from './lightLevel';
import type { OpponentId } from './useGameStore';

export const SETTINGS_STORAGE_KEY = 'chompchomp.settings';
export const SETTINGS_VERSION = 1;

/** The four preset levels. Play remembers only these; the Custom Sandbox is never remembered (D53). */
export type PresetLevelId = Exclude<OpponentId, 'CUSTOM'>;
export const LEVEL_IDS: readonly PresetLevelId[] = ['L1', 'L2', 'L3', 'L4'];

export const isLevelId = (value: unknown): value is PresetLevelId =>
  typeof value === 'string' && (LEVEL_IDS as readonly string[]).includes(value);

export interface Settings {
  readonly lightLevel: LightLevel;
  /** The level to open on Play, or null until the player has chosen one (then Level 1). */
  readonly lastLevel: PresetLevelId | null;
}

export const DEFAULT_SETTINGS: Settings = { lightLevel: DEFAULT_LIGHT_LEVEL, lastLevel: null };

/**
 * Turns whatever was saved into valid settings. Missing, unreadable, not an object, or a different version:
 * all the defaults. Otherwise each field falls back on its own. Never throws.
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
  return {
    lightLevel: parseLightLevel(record.lightLevel),
    lastLevel: isLevelId(record.lastLevel) ? record.lastLevel : DEFAULT_SETTINGS.lastLevel,
  };
};

export const serializeSettings = (settings: Settings): string =>
  JSON.stringify({ version: SETTINGS_VERSION, lightLevel: settings.lightLevel, lastLevel: settings.lastLevel });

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
  /** Only the four levels are kept: anything else (the sandbox, unknown values) is ignored; null forgets the level. */
  setLastLevel(level: PresetLevelId | null): void;
  /** Back to the defaults, for Reset saved data. */
  resetSettings(): void;
}

export const createSettingsStore = (initial: Settings = DEFAULT_SETTINGS) =>
  create<SettingsState>()(
    subscribeWithSelector((set, get) => ({
      lightLevel: initial.lightLevel,
      lastLevel: initial.lastLevel,
      setLightLevel(level) {
        const next = parseLightLevel(level);
        if (next !== get().lightLevel) set({ lightLevel: next });
      },
      setLastLevel(level) {
        if (level !== null && !isLevelId(level)) return;
        if (level !== get().lastLevel) set({ lastLevel: level });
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
export const settingsOf = (state: Settings): Settings => ({ lightLevel: state.lightLevel, lastLevel: state.lastLevel });

/** Saves every change of the store; returns an unsubscribe. A failing write is ignored (never throws). */
export const persistSettings = (
  store: SettingsStore = useSettingsStore,
  storage: SettingsStorage = createSettingsStorage(),
): (() => void) =>
  store.subscribe(
    (state) => state,
    (state, previous) => {
      if (state.lightLevel === previous.lightLevel && state.lastLevel === previous.lastLevel) return;
      storage.save(settingsOf(state));
    },
  );
