import { describe, expect, it } from 'vitest';
import {
  START_DATE,
  addDays,
  compareDates,
  dateKey,
  dateOfDayNumber,
  dayNumber,
  daysInMonth,
  isValidDate,
  localDateOf,
  parseDateKey,
  sameDate,
  weekday,
} from './dates';
import type { LocalDate } from './dates';

const d = (year: number, month: number, day: number): LocalDate => ({ year, month, day });

describe('dayNumber', () => {
  it('is 0 on the start date and counts whole days from it', () => {
    expect(dayNumber(START_DATE)).toBe(0);
    expect(dayNumber(d(2026, 1, 2))).toBe(1);
    expect(dayNumber(d(2026, 1, 31))).toBe(30);
    expect(dayNumber(d(2026, 2, 1))).toBe(31);
    expect(dayNumber(d(2026, 12, 31))).toBe(364);
    expect(dayNumber(d(2027, 1, 1))).toBe(365);
  });

  it('is negative before the start date', () => {
    expect(dayNumber(d(2025, 12, 31))).toBe(-1);
    expect(dayNumber(d(2025, 1, 1))).toBe(-365);
  });

  it('crosses month and year boundaries without a gap or a repeat', () => {
    expect(dayNumber(d(2026, 3, 1)) - dayNumber(d(2026, 2, 28))).toBe(1);
    expect(dayNumber(d(2026, 5, 1)) - dayNumber(d(2026, 4, 30))).toBe(1);
    expect(dayNumber(d(2027, 1, 1)) - dayNumber(d(2026, 12, 31))).toBe(1);
  });

  it('handles the leap day of 2028, and not 2100', () => {
    expect(dayNumber(d(2028, 2, 29)) - dayNumber(d(2028, 2, 28))).toBe(1);
    expect(dayNumber(d(2028, 3, 1)) - dayNumber(d(2028, 2, 29))).toBe(1);
    expect(dayNumber(d(2028, 1, 1))).toBe(730);
    expect(dayNumber(d(2029, 1, 1)) - dayNumber(d(2028, 1, 1))).toBe(366);
    expect(dayNumber(d(2100, 3, 1)) - dayNumber(d(2100, 2, 28))).toBe(1);
    expect(dayNumber(d(2000, 3, 1)) - dayNumber(d(2000, 2, 28))).toBe(2);
  });

  it('goes up by exactly one for every day of five years, and round-trips', () => {
    let date = START_DATE;
    for (let i = 0; i < 365 * 5 + 2; i++) {
      expect(dayNumber(date)).toBe(i);
      expect(dateOfDayNumber(i)).toEqual(date);
      expect(isValidDate(date)).toBe(true);
      date = addDays(date, 1);
    }
  });

  it('is the same across the daylight-saving weeks of 2026 (US 8 March and 1 November, EU 29 March and 25 October)', () => {
    for (const [start, end] of [
      [d(2026, 3, 5), d(2026, 3, 12)],
      [d(2026, 3, 26), d(2026, 4, 2)],
      [d(2026, 10, 22), d(2026, 10, 29)],
      [d(2026, 10, 29), d(2026, 11, 5)],
    ] as const) {
      expect(dayNumber(end) - dayNumber(start)).toBe(7);
    }
    // Each day of those weeks, taken from a local Date at 00:00 and at 23:59, is the same calendar day.
    for (const [month, day] of [[3, 8], [3, 9], [3, 29], [3, 30], [10, 25], [10, 26], [11, 1], [11, 2]] as const) {
      const early = localDateOf(new Date(2026, month - 1, day, 0, 0, 0));
      const late = localDateOf(new Date(2026, month - 1, day, 23, 59, 59));
      expect(early).toEqual(d(2026, month, day));
      expect(late).toEqual(d(2026, month, day));
      expect(dayNumber(early)).toBe(dayNumber(late));
    }
  });
});

describe('addDays and compareDates', () => {
  it('adds and subtracts across months, years and leap days', () => {
    expect(addDays(d(2026, 1, 31), 1)).toEqual(d(2026, 2, 1));
    expect(addDays(d(2026, 12, 31), 1)).toEqual(d(2027, 1, 1));
    expect(addDays(d(2026, 1, 1), -1)).toEqual(d(2025, 12, 31));
    expect(addDays(d(2028, 2, 28), 1)).toEqual(d(2028, 2, 29));
    expect(addDays(d(2028, 2, 28), 2)).toEqual(d(2028, 3, 1));
    expect(addDays(d(2026, 6, 15), 0)).toEqual(d(2026, 6, 15));
    expect(addDays(d(2026, 1, 1), 406)).toEqual(d(2027, 2, 11));
  });

  it('orders dates', () => {
    expect(compareDates(d(2026, 5, 1), d(2026, 5, 2))).toBeLessThan(0);
    expect(compareDates(d(2027, 1, 1), d(2026, 12, 31))).toBeGreaterThan(0);
    expect(compareDates(d(2026, 5, 1), d(2026, 5, 1))).toBe(0);
    expect(sameDate(d(2026, 5, 1), d(2026, 5, 1))).toBe(true);
    expect(sameDate(d(2026, 5, 1), d(2026, 5, 2))).toBe(false);
  });
});

describe('weekday', () => {
  it('matches known dates (0 is Sunday)', () => {
    expect(weekday(d(2026, 1, 1))).toBe(4); // Thursday
    expect(weekday(d(1970, 1, 1))).toBe(4); // Thursday
    expect(weekday(d(2000, 1, 1))).toBe(6); // Saturday
    expect(weekday(d(2024, 2, 29))).toBe(4); // Thursday
    expect(weekday(d(2026, 10, 14))).toBe(3); // Wednesday
    expect(weekday(d(2025, 12, 31))).toBe(3); // Wednesday
    expect(weekday(d(2026, 11, 29))).toBe(0); // Sunday
    expect(weekday(d(1969, 12, 31))).toBe(3); // Wednesday, before the 1970 epoch
  });

  it('steps through the seven days in order', () => {
    for (let i = 0; i < 30; i++) {
      expect(weekday(dateOfDayNumber(i + 1))).toBe((weekday(dateOfDayNumber(i)) + 1) % 7);
    }
  });

  it('agrees with the browser calendar for every day of 2026 to 2029', () => {
    for (let i = 0; i < 365 * 4; i++) {
      const date = dateOfDayNumber(i);
      expect(weekday(date)).toBe(new Date(date.year, date.month - 1, date.day).getDay());
    }
  });
});

describe('dateKey and parseDateKey', () => {
  it('writes a padded key and reads it back', () => {
    expect(dateKey(d(2026, 10, 14))).toBe('2026-10-14');
    expect(dateKey(d(2026, 1, 5))).toBe('2026-01-05');
    expect(parseDateKey('2026-10-14')).toEqual(d(2026, 10, 14));
    expect(parseDateKey(dateKey(d(2028, 2, 29)))).toEqual(d(2028, 2, 29));
  });

  it('keys sort in date order', () => {
    const keys = [d(2027, 1, 1), d(2026, 12, 31), d(2026, 2, 3), d(2026, 10, 1)].map(dateKey);
    expect([...keys].sort()).toEqual(['2026-02-03', '2026-10-01', '2026-12-31', '2027-01-01']);
  });

  it('rejects anything that is not exactly a real YYYY-MM-DD, without throwing', () => {
    for (const bad of ['', '2026-1-1', '2026-13-01', '2026-00-10', '2026-02-29', '2026-04-31', '2026-10-14 ', '20261014', 'today']) {
      expect(parseDateKey(bad)).toBeNull();
    }
    for (const bad of [null, undefined, 20261014, {}, []]) expect(parseDateKey(bad)).toBeNull();
    expect(parseDateKey('2028-02-29')).toEqual(d(2028, 2, 29));
  });
});

describe('isValidDate and daysInMonth', () => {
  it('knows month lengths and leap years', () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2100, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(daysInMonth(2026, 12)).toBe(31);
  });

  it('rejects impossible dates', () => {
    expect(isValidDate(d(2026, 2, 29))).toBe(false);
    expect(isValidDate(d(2026, 0, 1))).toBe(false);
    expect(isValidDate(d(2026, 1, 0))).toBe(false);
    expect(isValidDate(d(2026, 1.5, 1))).toBe(false);
    expect(isValidDate(d(NaN, 1, 1))).toBe(false);
    expect(isValidDate(d(2026, 6, 30))).toBe(true);
  });
});
