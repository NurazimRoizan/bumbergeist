import { dateOfDayNumber, weekday } from './dates';
import type { Weekday } from './dates';
import type { DailyLabel, DailyPuzzle } from './puzzle';

/**
 * The pool's order rule (decision D104): the difficulty follows the weekday, the same in every week. Monday and
 * Tuesday are easy, Wednesday to Friday medium, Saturday and Sunday hard. `puzzleForDay` joins this file with task 2.4.
 */
export function labelForWeekday(day: Weekday): DailyLabel {
  if (day === 1 || day === 2) return 'easy';
  if (day === 6 || day === 0) return 'hard';
  return 'medium';
}

/** The label of pool entry `index`: the weekday of the date it is first shown on (day number `index`, from `START_DATE`). */
export const labelForIndex = (index: number): DailyLabel => labelForWeekday(weekday(dateOfDayNumber(index)));

/**
 * The puzzle shown on day number `day` (days since `START_DATE`, see `dayNumber`): entry `day` of the pool, and the
 * pool starts again when it is used up (decision D105). A day before the start date uses the same wrap. The date is
 * the only input, so everyone sees the same puzzle on the same date. An empty pool has no puzzle (null).
 */
export function puzzleForDay(pool: readonly DailyPuzzle[], day: number): DailyPuzzle | null {
  if (pool.length === 0 || !Number.isInteger(day)) return null;
  return pool[((day % pool.length) + pool.length) % pool.length] ?? null;
}