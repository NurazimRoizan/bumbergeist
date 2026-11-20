/**
 * Calendar dates for the daily puzzle (daily-puzzle requirements 1.1 and 5.4, decision D97). Everything here works on
 * plain year, month and day numbers, never on timestamps, so a time zone or a daylight-saving change cannot move a
 * date. The only place a `Date` appears is `localDateOf`, which reads the device's local calendar fields once.
 * Pure: no React, no stores, no clock.
 */

/** A calendar day. `month` is 1 to 12 and `day` is 1 to 31 (not zero-based like `Date`). */
export interface LocalDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** 0 is Sunday, like `Date.getDay()`. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Day number 0: the first day the daily puzzle counts from. */
export const START_DATE: LocalDate = { year: 2026, month: 1, day: 1 };

const isLeapYear = (year: number): boolean => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

export const daysInMonth = (year: number, month: number): number =>
  month === 2 && isLeapYear(year) ? 29 : (DAYS_IN_MONTH[month - 1] ?? 0);

/** True for a real calendar day (whole numbers, a real month, a day that month has). */
export const isValidDate = (date: LocalDate): boolean =>
  Number.isInteger(date.year) &&
  Number.isInteger(date.month) &&
  Number.isInteger(date.day) &&
  date.year >= 1 &&
  date.year <= 9999 &&
  date.month >= 1 &&
  date.month <= 12 &&
  date.day >= 1 &&
  date.day <= daysInMonth(date.year, date.month);

/** Days from 1970-01-01 (the civil-calendar formula: every year is cut at 1 March so the leap day is last). */
const daysFromCivil = ({ year, month, day }: LocalDate): number => {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
};

/** The inverse of `daysFromCivil`. */
const civilFromDays = (days: number): LocalDate => {
  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  return { year: yoe + era * 400 + (month <= 2 ? 1 : 0), month, day };
};

const START_DAYS = daysFromCivil(START_DATE);

/** The whole number of calendar days since 2026-01-01 (0 on that day, negative before it). */
export const dayNumber = (date: LocalDate): number => daysFromCivil(date) - START_DAYS;

/** The date of a day number (the inverse of `dayNumber`). */
export const dateOfDayNumber = (day: number): LocalDate => civilFromDays(day + START_DAYS);

/** The date `count` days later (earlier when negative). */
export const addDays = (date: LocalDate, count: number): LocalDate => dateOfDayNumber(dayNumber(date) + count);

/** Negative when `a` is earlier, 0 when equal, positive when later. */
export const compareDates = (a: LocalDate, b: LocalDate): number => dayNumber(a) - dayNumber(b);

export const sameDate = (a: LocalDate, b: LocalDate): boolean => a.year === b.year && a.month === b.month && a.day === b.day;

/** The weekday of a date: 0 is Sunday, 1 Monday, ... 6 Saturday. 1970-01-01 was a Thursday. */
export const weekday = (date: LocalDate): Weekday => (((daysFromCivil(date) + 4) % 7) + 7) % 7 as Weekday;

const pad = (value: number, width: number): string => String(value).padStart(width, '0');

/** A date as a saved key, for example `2026-10-14`. */
export const dateKey = ({ year, month, day }: LocalDate): string => `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;

/** The date a key names, or null for anything that is not exactly `YYYY-MM-DD` of a real day. Never throws. */
export const parseDateKey = (key: unknown): LocalDate | null => {
  if (typeof key !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (match === null) return null;
  const date: LocalDate = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  return isValidDate(date) ? date : null;
};

/** The device's local calendar day of a `Date`: its local year, month and day, with the time of day dropped. */
export const localDateOf = (when: Date): LocalDate => ({
  year: when.getFullYear(),
  month: when.getMonth() + 1,
  day: when.getDate(),
});
