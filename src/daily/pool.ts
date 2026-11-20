import { dateOfDayNumber, weekday } from './dates';
import type { Weekday } from './dates';
import type { DailyLabel } from './puzzle';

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
