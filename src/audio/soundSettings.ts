/**
 * Sound settings: pure parsing and defaults plus a small injectable store (themed-audio requirements 4.2, 4.3).
 * Saved as JSON (the volume as level; older saves had olume 0, 1 or 2) under `bumbergeist.sound`. It reuses the safe wrapper from `src/store/keyValueStorage.ts`, so
 * reading or writing never throws.
 *
 * Defaults (decision D35, which replaced D17): sound effects and ambient music ON at medium volume. Nothing
 * plays before the first tap (the browser's autoplay rule; the engine waits for it). A saved choice always wins.
 */
import { createSafeStorage, getBrowserStorage } from '../store/keyValueStorage';
import type { KeyValueStore, SafeStorage } from '../store/keyValueStorage';

export const SOUND_STORAGE_KEY = 'bumbergeist.sound';

/** The volume slider position, from 0 (silent) to 1 (loudest). */
export type VolumeLevel = number;

export interface SoundSettings {
  readonly muted: boolean;
  readonly volume: VolumeLevel;
  readonly ambience: boolean;
}

export const DEFAULT_SOUND_SETTINGS: SoundSettings = { muted: false, volume: 0.5, ambience: true };

/** The master gain at the loudest slider position. */
export const MAX_GAIN = 0.8;

/** The slider's middle gives a master gain of 0.5, the medium of requirement 1.4: gain = MAX_GAIN * level ^ VOLUME_CURVE. */
const VOLUME_CURVE = Math.log(0.5 / MAX_GAIN) / Math.log(0.5);

/** The master gain for a slider position (0 is silent, 0.5 is 0.5, 1 is MAX_GAIN). */
export const gainOfLevel = (level: VolumeLevel): number => MAX_GAIN * Math.pow(Math.min(1, Math.max(0, level)), VOLUME_CURVE);

/** The slider position that gives a master gain (the inverse of gainOfLevel). */
const levelOfGain = (gain: number): VolumeLevel => Math.pow(gain / MAX_GAIN, 1 / VOLUME_CURVE);

/** The three steps older versions saved as olume 0, 1 and 2, by the gain they had. */
const LEGACY_GAINS: Readonly<Record<number, number>> = { 0: 0.25, 1: 0.5, 2: 0.8 };

export const isVolumeLevel = (value: unknown): value is VolumeLevel => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;

const parseVolume = (record: Record<string, unknown>): VolumeLevel => {
  if (isVolumeLevel(record.level)) return record.level;
  const legacy = typeof record.volume === 'number' ? LEGACY_GAINS[record.volume] : undefined;
  return legacy === undefined ? DEFAULT_SOUND_SETTINGS.volume : levelOfGain(legacy);
};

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
    volume: parseVolume(record),
    ambience: typeof record.ambience === 'boolean' ? record.ambience : DEFAULT_SOUND_SETTINGS.ambience,
  };
};

export const serializeSoundSettings = (settings: SoundSettings): string =>
  JSON.stringify({ muted: settings.muted, level: settings.volume, ambience: settings.ambience });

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
