import { MAX_BELT_LENGTH, MIN_BELT_LENGTH } from '../core';
import { parseBelt } from '../campaign/progress';
import { createSafeStorage, getBrowserStorage } from '../store/keyValueStorage';
import type { KeyValueStore } from '../store/keyValueStorage';
import { parseDateKey } from './dates';
import { EMPTY_STREAK_STATE, trimHistory } from './streak';
import type { DailyResult } from './streak';
import { DAILY_VERSION } from './types';
import type { DailyState, TodayAttempt } from './types';

/**
 * Safe reading and writing of the daily puzzle's saved data (daily-puzzle requirement 5.3). One JSON value under
 * `bumbergeist.daily`; the `bumbergeist.` prefix means Reset saved data clears the key (requirement 5.5). Never
 * throws: a missing, blocked or corrupt store gives the empty state, a bad field falls back to its empty value, and a
 * failed write returns false.
 */

export const DAILY_STORAGE_KEY = 'bumbergeist.daily';

export const EMPTY_DAILY_STATE: DailyState = { ...EMPTY_STREAK_STATE, version: DAILY_VERSION, today: null };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100000;
const isPositiveInt = (v: unknown): v is number => isCount(v) && v >= 1;
const isDateKey = (v: unknown): v is string => parseDateKey(v) !== null;

const parseResult = (value: unknown): DailyResult | null => {
  if (!isRecord(value)) return null;
  const { date, stars, rounds, length } = value;
  if (!isDateKey(date)) return null;
  if (stars !== 1 && stars !== 2 && stars !== 3) return null;
  if (!isPositiveInt(rounds)) return null;
  if (!isCount(length) || length < MIN_BELT_LENGTH || length > MAX_BELT_LENGTH) return null;
  return { date, stars, rounds, length };
};

const parseToday = (value: unknown): TodayAttempt | null => {
  if (!isRecord(value) || !isDateKey(value.date)) return null;
  return {
    date: value.date,
    belt: parseBelt(value.belt),
    attempts: isCount(value.attempts) ? value.attempts : 0,
    won: value.won === true,
  };
};

/**
 * Turns whatever was saved into a valid state, and never throws. Missing, unreadable or another version: the empty
 * state. Bad history entries are dropped one by one (the rest is trimmed and sorted); a streak without any history
 * is 0; the best streak is never below the streak.
 */
export function parseDailyState(raw: string | null): DailyState {
  if (raw === null) return EMPTY_DAILY_STATE;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return EMPTY_DAILY_STATE;
  }
  if (!isRecord(data) || data.version !== DAILY_VERSION) return EMPTY_DAILY_STATE;

  const history = trimHistory(Array.isArray(data.history) ? data.history.flatMap((e): DailyResult[] => { const r = parseResult(e); return r === null ? [] : [r]; }) : []);
  const streak = history.length > 0 && isCount(data.streak) ? data.streak : 0;
  return {
    version: DAILY_VERSION,
    lastSeenDate: isDateKey(data.lastSeenDate) ? data.lastSeenDate : null,
    streak,
    bestStreak: Math.max(streak, isCount(data.bestStreak) ? data.bestStreak : 0),
    graceUsedOn: isDateKey(data.graceUsedOn) ? data.graceUsedOn : null,
    history,
    today: parseToday(data.today),
  };
}

export const serializeDailyState = (state: DailyState): string => JSON.stringify(state);

export interface DailyStorage {
  load(): DailyState;
  /** True when written; false (never a throw) when it could not be. */
  save(state: DailyState): boolean;
}

export const createDailyStorage = (store: KeyValueStore | null | undefined = getBrowserStorage()): DailyStorage => {
  const safe = createSafeStorage(store);
  return {
    load: () => parseDailyState(safe.get(DAILY_STORAGE_KEY)),
    save: (state) => safe.set(DAILY_STORAGE_KEY, serializeDailyState(state)),
  };
};
