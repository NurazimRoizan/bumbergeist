import { createSafeStorage, getBrowserStorage } from '../store/keyValueStorage';
import type { KeyValueStore } from '../store/keyValueStorage';
import { LEVELS } from './levels';
import { parseProgress, serializeProgress } from './progress';
import type { Progress } from './progress';
import type { CampaignLevel } from './types';

/**
 * Safe reading and writing of campaign progress (campaign requirement 5.1). One JSON value under
 * `bumbergeist.progress`; the `bumbergeist.` prefix means Reset saved data clears it (requirement 5.7). Never throws:
 * a missing, blocked or corrupt store gives empty progress, and a failed write returns false.
 */

export const PROGRESS_STORAGE_KEY = 'bumbergeist.progress';

export interface ProgressStorage {
  load(): Progress;
  /** True when written; false (never a throw) when it could not be. */
  save(progress: Progress): boolean;
}

export const createProgressStorage = (
  store: KeyValueStore | null | undefined = getBrowserStorage(),
  levels: readonly CampaignLevel[] = LEVELS,
): ProgressStorage => {
  const safe = createSafeStorage(store);
  return {
    load: () => parseProgress(safe.get(PROGRESS_STORAGE_KEY), levels),
    save: (progress) => safe.set(PROGRESS_STORAGE_KEY, serializeProgress(progress)),
  };
};
