import { addDays, compareDates, dateKey, parseDateKey, weekday } from './dates';
import type { LocalDate, Weekday } from './dates';
import type { StreakState } from './streak';

/**
 * The last seven days as small marks on the Daily screen (daily-puzzle requirement 4.2 and 6.2). Pure: the date comes
 * in as an argument. Seven marks, oldest first, the last one is today.
 *
 * - `won`: a win on that day (with its stars).
 * - `missed`: a day with no win after the player's first win (D102: a grace day is never hidden or shown differently).
 * - `blank`: a day before the player's first win, or today when it is not won yet and the earliest win is later;
 *   nothing was missed because nothing had started.
 * - `open`: today, not won yet.
 */
export type MarkStatus = 'won' | 'missed' | 'blank' | 'open';

export interface WeekMark {
  readonly date: LocalDate;
  readonly isToday: boolean;
  readonly status: MarkStatus;
  /** Stars of the win, 0 when not won. */
  readonly stars: 0 | 1 | 2 | 3;
  /** One letter for the circle: M T W T F S S. */
  readonly letter: string;
  /** The full weekday name, for the screen reader label. */
  readonly dayName: string;
  /** "Monday, won, 3 stars" (requirement 6.2). */
  readonly label: string;
}

const NAMES: readonly string[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const dayNameOf = (day: Weekday): string => NAMES[day] ?? '';

export function weekMarks(state: Pick<StreakState, 'history'>, today: LocalDate): readonly WeekMark[] {
  const first = state.history[0] === undefined ? null : parseDateKey(state.history[0].date);
  return Array.from({ length: 7 }, (_, i): WeekMark => {
    const date = addDays(today, i - 6);
    const isToday = i === 6;
    const win = state.history.find((entry) => entry.date === dateKey(date));
    const wd = weekday(date);
    const dayName = dayNameOf(wd);
    const stars = win === undefined ? 0 : win.stars;
    let status: MarkStatus;
    if (win !== undefined) status = 'won';
    else if (isToday) status = 'open';
    else status = first !== null && compareDates(date, first) > 0 ? 'missed' : 'blank';
    const words =
      status === 'won' ? `won, ${stars} ${stars === 1 ? 'star' : 'stars'}` : status === 'missed' ? 'missed' : status === 'open' ? 'not played yet' : 'no puzzle yet';
    return { date, isToday, status, stars, letter: dayName.charAt(0), dayName, label: `${isToday ? 'Today, ' : ''}${dayName}, ${words}` };
  });
}