import { describe, expect, it } from 'vitest';
import { addDays, dateKey } from './dates';
import type { LocalDate } from './dates';
import {
  EMPTY_STREAK_STATE,
  GRACE_COOLDOWN_DAYS,
  HISTORY_LIMIT,
  applyLastSeen,
  currentStreak,
  graceAvailable,
  recordWin,
  trimHistory,
} from './streak';
import type { DailyResult, StreakState } from './streak';

const d = (year: number, month: number, day: number): LocalDate => ({ year, month, day });
const RESULT = { stars: 2 as const, rounds: 12, length: 3 };
const DAY0 = d(2026, 3, 1);
const day = (n: number): LocalDate => addDays(DAY0, n);

/** Wins on the given offsets from DAY0, in order. */
const winsOn = (...offsets: number[]): StreakState => offsets.reduce((s, n) => recordWin(s, day(n), RESULT), EMPTY_STREAK_STATE);

describe('recordWin', () => {
  it('starts a streak of one on the first win and remembers the result', () => {
    const s = recordWin(EMPTY_STREAK_STATE, DAY0, RESULT);
    expect(s.streak).toBe(1);
    expect(s.bestStreak).toBe(1);
    expect(s.lastSeenDate).toBe('2026-03-01');
    expect(s.history).toEqual([{ date: '2026-03-01', ...RESULT }]);
    expect(s.graceUsedOn).toBeNull();
  });

  it('adds one for each consecutive day', () => {
    const s = winsOn(0, 1, 2, 3);
    expect(s.streak).toBe(4);
    expect(s.bestStreak).toBe(4);
    expect(s.graceUsedOn).toBeNull();
  });

  it('does not count the same day twice, and returns the same state', () => {
    const once = winsOn(0, 1);
    const twice = recordWin(once, day(1), { stars: 3, rounds: 4, length: 2 });
    expect(twice).toBe(once);
    expect(twice.streak).toBe(2);
    expect(twice.history).toHaveLength(2);
  });

  it('resets to one after a gap of two or more missed days, and keeps the best', () => {
    const s = winsOn(0, 1, 2, 5);
    expect(s.streak).toBe(1);
    expect(s.bestStreak).toBe(3);
    expect(s.graceUsedOn).toBeNull();
    expect(winsOn(0, 1, 2, 30).streak).toBe(1);
  });

  it('ignores a win dated before the latest win (a clock moved back)', () => {
    const s = winsOn(0, 1, 2);
    expect(recordWin(s, day(0), RESULT)).toBe(s);
    expect(recordWin(s, day(1), RESULT)).toBe(s);
    const earlier = recordWin(s, day(-5), RESULT);
    expect(earlier).toBe(s);
  });

  it('crosses a month end, a year end and a leap day', () => {
    let s = EMPTY_STREAK_STATE;
    for (const date of [d(2026, 12, 30), d(2026, 12, 31), d(2027, 1, 1), d(2027, 1, 2)]) s = recordWin(s, date, RESULT);
    expect(s.streak).toBe(4);
    let leap = EMPTY_STREAK_STATE;
    for (const date of [d(2028, 2, 28), d(2028, 2, 29), d(2028, 3, 1)]) leap = recordWin(leap, date, RESULT);
    expect(leap.streak).toBe(3);
    // 28 February to 1 March in a common year is only one step.
    let common = EMPTY_STREAK_STATE;
    for (const date of [d(2026, 2, 28), d(2026, 3, 1)]) common = recordWin(common, date, RESULT);
    expect(common.streak).toBe(2);
  });

  it('counts consecutive days across the daylight-saving weeks of 2026', () => {
    let s = EMPTY_STREAK_STATE;
    for (let n = 0; n < 8; n++) s = recordWin(s, addDays(d(2026, 3, 5), n), RESULT); // US change on 8 March
    expect(s.streak).toBe(8);
    let eu = EMPTY_STREAK_STATE;
    for (let n = 0; n < 8; n++) eu = recordWin(eu, addDays(d(2026, 10, 22), n), RESULT); // EU change on 25 October, US on 1 November
    expect(eu.streak).toBe(8);
  });
});

describe('the silent grace day (D102)', () => {
  it('keeps the streak after exactly one missed day and counts the win', () => {
    const s = winsOn(0, 1, 2, 4); // day 3 missed
    expect(s.streak).toBe(4);
    expect(s.bestStreak).toBe(4);
    expect(s.graceUsedOn).toBe(dateKey(day(3)));
    expect(s.history.map((r) => r.date)).not.toContain(dateKey(day(3)));
  });

  it('works for a streak of one (a win, a missed day, a win)', () => {
    expect(winsOn(0, 2).streak).toBe(2);
  });

  it('is not available again within 7 days of the missed day, so a second gap resets', () => {
    const s = winsOn(0, 1, 3, 5); // day 2 missed (grace), day 4 missed 2 days later
    expect(s.streak).toBe(1);
    expect(s.graceUsedOn).toBe(dateKey(day(2)));
  });

  it('is available again once the cooldown has passed', () => {
    // Missed day 2 uses it. A second missed day exactly 7 days later may use it again; 6 days later may not.
    const base = winsOn(0, 1, 3);
    const later = [4, 5, 6, 7, 8, 10].reduce((s, n) => recordWin(s, day(n), RESULT), base); // missed day 9 = 2 + 7
    expect(later.streak).toBe(9);
    expect(later.graceUsedOn).toBe(dateKey(day(9)));
    const tooSoon = [4, 5, 6, 7, 9].reduce((s, n) => recordWin(s, day(n), RESULT), base); // missed day 8 = 2 + 6
    expect(tooSoon.streak).toBe(1);
    expect(GRACE_COOLDOWN_DAYS).toBe(7);
  });

  it('never bridges two missed days in a row', () => {
    expect(winsOn(0, 1, 4).streak).toBe(1);
  });

  it('keeps the grace date after a reset, so the cooldown still counts', () => {
    const s = winsOn(0, 2, 6); // grace for day 1, then a reset on day 6
    expect(s.streak).toBe(1);
    expect(s.graceUsedOn).toBe(dateKey(day(1)));
    expect(graceAvailable(s, day(7))).toBe(false); // 6 days after day 1
    expect(graceAvailable(s, day(8))).toBe(true); // 7 days after
  });
});

describe('currentStreak', () => {
  it('is 0 with no wins', () => {
    expect(currentStreak(EMPTY_STREAK_STATE, DAY0)).toBe(0);
  });

  it('shows the streak on the day of the win and the day after', () => {
    const s = winsOn(0, 1, 2);
    expect(currentStreak(s, day(2))).toBe(3);
    expect(currentStreak(s, day(3))).toBe(3); // today not played yet
  });

  it('keeps the streak the day after a missed day while a grace day is available', () => {
    const s = winsOn(0, 1, 2);
    expect(currentStreak(s, day(4))).toBe(3); // day 3 missed, a win today would bridge it
  });

  it('drops to 0 once the streak cannot be continued', () => {
    const s = winsOn(0, 1, 2);
    expect(currentStreak(s, day(5))).toBe(0); // two days missed
    expect(currentStreak(s, day(100))).toBe(0);
    // The grace day was used recently, so one missed day is enough to lose it.
    const used = winsOn(0, 2, 3);
    expect(currentStreak(used, day(5))).toBe(0); // missed day 4 is 3 days after the last grace day (day 1)
    expect(currentStreak(used, day(4))).toBe(3); // yesterday's win keeps it alive
  });

  it('agrees with recordWin: what is shown as alive is what a win today continues', () => {
    const s = winsOn(0, 1, 2);
    for (let n = 3; n < 10; n++) {
      const shown = currentStreak(s, day(n));
      const after = recordWin(s, day(n), RESULT).streak;
      expect(after).toBe(shown === 0 ? 1 : shown + 1);
    }
    const used = winsOn(0, 2, 3);
    for (let n = 4; n < 12; n++) {
      const shown = currentStreak(used, day(n));
      expect(recordWin(used, day(n), RESULT).streak).toBe(shown === 0 ? 1 : shown + 1);
    }
  });

  it('does not drop for a date before the latest win (a clock moved back)', () => {
    const s = winsOn(0, 1, 2);
    expect(currentStreak(s, day(0))).toBe(3);
  });
});

describe('applyLastSeen', () => {
  it('uses the device date and remembers it when it is the latest', () => {
    const { state, today } = applyLastSeen(EMPTY_STREAK_STATE, DAY0);
    expect(today).toEqual(DAY0);
    expect(state.lastSeenDate).toBe('2026-03-01');
  });

  it('keeps the later date when the device clock goes backwards', () => {
    const seen = applyLastSeen(EMPTY_STREAK_STATE, day(10)).state;
    const back = applyLastSeen(seen, day(3));
    expect(back.today).toEqual(day(10));
    expect(back.state).toBe(seen);
  });

  it('moves forward when the device date is later', () => {
    const seen = applyLastSeen(EMPTY_STREAK_STATE, day(10)).state;
    const ahead = applyLastSeen(seen, day(11));
    expect(ahead.today).toEqual(day(11));
    expect(ahead.state.lastSeenDate).toBe(dateKey(day(11)));
  });

  it('cannot be farmed by moving the clock back and forth', () => {
    let s = winsOn(0, 1, 2);
    s = applyLastSeen(s, day(2)).state;
    const { state, today } = applyLastSeen(s, day(0)); // clock moved back
    expect(today).toEqual(day(2));
    expect(recordWin(state, today, RESULT)).toBe(state); // already won on that day
    expect(state.streak).toBe(3);
  });

  it('treats an unreadable saved date as never seen', () => {
    const state: StreakState = { ...EMPTY_STREAK_STATE, lastSeenDate: 'garbage' };
    expect(applyLastSeen(state, DAY0).today).toEqual(DAY0);
  });
});

describe('trimHistory', () => {
  const entry = (n: number): DailyResult => ({ date: dateKey(day(n)), ...RESULT });

  it('keeps the latest 30, oldest first', () => {
    const many = Array.from({ length: 45 }, (_, n) => entry(n));
    const trimmed = trimHistory(many);
    expect(trimmed).toHaveLength(HISTORY_LIMIT);
    expect(trimmed[0]?.date).toBe(dateKey(day(15)));
    expect(trimmed[HISTORY_LIMIT - 1]?.date).toBe(dateKey(day(44)));
  });

  it('sorts, and keeps one entry per date', () => {
    const trimmed = trimHistory([entry(3), entry(1), { ...entry(3), stars: 1 }, entry(2)]);
    expect(trimmed.map((r) => r.date)).toEqual([dateKey(day(1)), dateKey(day(2)), dateKey(day(3))]);
    expect(trimmed[2]?.stars).toBe(2); // the first entry for a date wins
  });

  it('trims inside recordWin too', () => {
    let s = EMPTY_STREAK_STATE;
    for (let n = 0; n < 40; n++) s = recordWin(s, day(n), RESULT);
    expect(s.history).toHaveLength(HISTORY_LIMIT);
    expect(s.streak).toBe(40);
    expect(s.bestStreak).toBe(40);
  });
});
