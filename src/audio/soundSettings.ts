/**
 * Sound settings: pure parsing and defaults plus a small injectable store (themed-audio requirements 4.2, 4.3).
 * Saved as JSON under `chompchomp.sound`. It reuses the safe wrapper from `src/store/keyValueStorage.ts`, so
 * reading or writing never throws.
 *
 * Defaults (decision D35, which replaced D17): sound effects and ambient music ON at medium volume. Nothing
 * plays before the first tap (the browser's autoplay rule; the engine waits for it). A saved choice always wins.
 */
import { createSafeStorage, getBrowserStorage } from '../store/keyValueStorage';
import type { KeyValueStore, SafeStorage } from '../store/keyValueStorage';

export const SOUND_STORAGE_KEY = 'chompchomp.sound';

/** 0 = low, 1 = medium, 2 = high. */
export type VolumeStep = 0 | 1 | 2;
export const VOLUME_STEPS: readonly VolumeStep[] = [0, 1, 2];

export interface SoundSettings {
  readonly muted: boolean;
  readonly volume: VolumeStep;
  readonly ambience: boolean;
}

export const DEFAULT_SOUND_SETTINGS: SoundSettings = { muted: false, volume: 1, ambience: true };

/**
 * The master gain of each step. Medium is the 0.5 default of requirement 1.4. A settings sheet can show
 * these steps without knowing the numbers.
 */
export const VOLUME_GAINS: Readonly<Record<VolumeStep, number>> = { 0: 0.25, 1: 0.5, 2: 0.8 };

export const isVolumeStep = (value: unknown): value is VolumeStep => value === 0 || value === 1 || value === 2;

/**
 * Turns whatever was saved into valid settings. Each field is checked on its own, so one bad field falls back
 * to its default and the others survive. Never throws.
 */
export const parseSoundSettings = (raw: string | null): SoundSettings => {
  if (raw === null) return DEFAULT_SOUND_SETTINGS;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return DEFAULT_SOUND_SETTINGS;
  }
  if (typeof data !== 'object' || data === null) return DEFAULT_SOUND_SETTINGS;
  const record = data as Record<string, unknown>;
  return {
    muted: typeof record.muted === 'boolean' ? record.muted : DEFAULT_SOUND_SETTINGS.muted,
    volume: isVolumeStep(record.volume) ? record.volume : DEFAULT_SOUND_SETTINGS.volume,
    ambience: typeof record.ambience === 'boolean' ? record.ambience : DEFAULT_SOUND_SETTINGS.ambience,
  };
};

export const serializeSoundSettings = (settings: SoundSettings): string =>
  JSON.stringify({ muted: settings.muted, volume: settings.volume, ambience: settings.ambience });

export interface SoundSettingsStorage {
  load(): SoundSettings;
  /** True when written; false (never a throw) when it could not be. */
  save(settings: SoundSettings): boolean;
}

/** Storage behind an injectable key-value store; the default is the browser's `localStorage` (or nothing). */
export const createSoundSettingsStorage = (
  store: KeyValueStore | null | undefined = getBrowserStorage(),
): SoundSettingsStorage => {
  const safe: SafeStorage = createSafeStorage(store);
  return {
    load: () => parseSoundSettings(safe.get(SOUND_STORAGE_KEY)),
    save: (settings) => safe.set(SOUND_STORAGE_KEY, serializeSoundSettings(settings)),
  };
};
