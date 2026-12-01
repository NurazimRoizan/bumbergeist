import { createSafeStorage, getBrowserStorage } from '../store/keyValueStorage';
import type { KeyValueStore } from '../store/keyValueStorage';
import { LESSON_PLANS } from './tutorialBelts';
import type { LessonId } from './tutorialBelts';

/**
 * What the tutorial remembers (requirements 1.4, 1.5 and 11.7, decisions D68 and D69): for each lesson, whether it was
 * finished or skipped. Saved as one JSON value under `bumbergeist.tutorial`: `{ "version": 1, "lessons": { "spot-and-bonk": "done" } }`.
 * Reading never throws; unknown lessons and bad values are dropped one by one. The key starts with `bumbergeist.`, so
 * Reset saved data clears it. Pure: the browser storage is injected.
 */

export const TUTORIAL_STORAGE_KEY = 'bumbergeist.tutorial';
export const TUTORIAL_VERSION = 1;

export type LessonStatus = 'done' | 'skipped';
export type TutorialProgress = Readonly<Partial<Record<LessonId, LessonStatus>>>;

export const NO_PROGRESS: TutorialProgress = {};

const LESSON_IDS: readonly string[] = LESSON_PLANS.map((p) => p.id);
const isLessonId = (value: string): value is LessonId => LESSON_IDS.includes(value);
const isStatus = (value: unknown): value is LessonStatus => value === 'done' || value === 'skipped';

/** Turns whatever was saved into valid progress. Missing, unreadable, a different version: nothing done. */
export function parseTutorialProgress(raw: string | null): TutorialProgress {
  if (raw === null) return NO_PROGRESS;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return NO_PROGRESS;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return NO_PROGRESS;
  const record = data as Record<string, unknown>;
  if (record.version !== TUTORIAL_VERSION) return NO_PROGRESS;
  const lessons = record.lessons;
  if (typeof lessons !== 'object' || lessons === null || Array.isArray(lessons)) return NO_PROGRESS;
  const progress: Partial<Record<LessonId, LessonStatus>> = {};
  for (const [id, status] of Object.entries(lessons)) {
    if (isLessonId(id) && isStatus(status)) progress[id] = status;
  }
  return progress;
}

export const serializeTutorialProgress = (progress: TutorialProgress): string =>
  JSON.stringify({ version: TUTORIAL_VERSION, lessons: progress });

/** The progress after a lesson ended. A finished lesson stays finished: skipping a replay does not undo it. */
export const withLessonStatus = (progress: TutorialProgress, id: LessonId, status: LessonStatus): TutorialProgress => {
  if (progress[id] === 'done' && status === 'skipped') return progress;
  if (progress[id] === status) return progress;
  return { ...progress, [id]: status };
};

/** True once lesson 1 has been finished or skipped: the first Play no longer starts the tutorial by itself. */
export const hasSeenTutorial = (progress: TutorialProgress): boolean => progress[LESSON_PLANS[0]?.id ?? 'spot-and-bonk'] !== undefined;

export interface TutorialStorage {
  load(): TutorialProgress;
  /** True when written; false (never a throw) when it could not be. */
  save(progress: TutorialProgress): boolean;
}

/** Storage behind an injectable key-value store; the default is the browser's `localStorage` (or nothing). */
export const createTutorialStorage = (store: KeyValueStore | null | undefined = getBrowserStorage()): TutorialStorage => {
  const safe = createSafeStorage(store);
  return {
    load: () => parseTutorialProgress(safe.get(TUTORIAL_STORAGE_KEY)),
    save: (progress) => safe.set(TUTORIAL_STORAGE_KEY, serializeTutorialProgress(progress)),
  };
};
