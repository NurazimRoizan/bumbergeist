import type { BeltEntry } from '../core';
import type { StreakState } from './streak';

/**
 * Today's attempt, remembered so leaving and coming back keeps the belt (daily-puzzle requirement 4.4). It belongs
 * to one date: when the date changes it is dropped.
 */
export interface TodayAttempt {
  /** `YYYY-MM-DD`. */
  readonly date: string;
  /** The belt of the last attempt or edit, or null before the first one. */
  readonly belt: readonly BeltEntry[] | null;
  /** Finished matches that were not won today (the hint counts them). */
  readonly attempts: number;
  readonly won: boolean;
}

export const DAILY_VERSION = 1;

/** Everything the daily puzzle saves under `bumbergeist.daily` (requirement 5.3). */
export interface DailyState extends StreakState {
  readonly version: typeof DAILY_VERSION;
  readonly today: TodayAttempt | null;
}
