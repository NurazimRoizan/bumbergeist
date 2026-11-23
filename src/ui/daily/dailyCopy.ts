import type { LocalDate } from '../../daily/dates';

/** Placeholder until the owner picks the name (open question 7). */
export const DAILY_NAME = "Today's puzzle";

/** "Tue 14 Oct" in the player's own language and order (requirement 6.4). Only formatting reads a `Date`. */
export const formatDailyDate = (date: LocalDate): string =>
  new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(date.year, date.month - 1, date.day));