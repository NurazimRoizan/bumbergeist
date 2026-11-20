import { addDays, compareDates, dateKey, dayNumber, parseDateKey } from './dates';
import type { LocalDate } from './dates';

/**
 * The daily streak (daily-puzzle requirement 5, decisions D97 and D102). Pure functions of a state and a date; the
 * date always comes in as an argument, nothing here reads a clock.
 *
 * The streak counts consecutive local days with a win. It has a SILENT grace day (D102): a win after exactly one
 * missed day keeps the streak, if no grace day was used in the 7 days before the missed day. Two or more missed
 * days in a row always reset it. Nothing tells the player about the grace day.
 */

/** What one won day keeps. */
export interface DailyResult {
  /** `YYYY-MM-DD`. */
  readonly date: string;
  readonly stars: 1 | 2 | 3;
  readonly rounds: number;
  /** Stickers on the winning belt. */
  readonly length: number;
}

/** The part of the saved daily state that the streak rules own. */
export interface StreakState {
  /** The latest date the app has seen, or null before the first launch. */
  readonly lastSeenDate: string | null;
  readonly streak: number;
  readonly bestStreak: number;
  /** The missed day a grace day was last used for, or null. */
  readonly graceUsedOn: string | null;
  /** The last `HISTORY_LIMIT` won days, oldest first, one per date. */
  readonly history: readonly DailyResult[];
}

export const HISTORY_LIMIT = 30;

/** A grace day may be used once in this many days: the missed day must be at least this far after the last one. */
export const GRACE_COOLDOWN_DAYS = 7;

export const EMPTY_STREAK_STATE: StreakState = {
  lastSeenDate: null,
  streak: 0,
  bestStreak: 0,
  graceUsedOn: null,
  history: [],
};

/** Keeps one entry per date (the first one wins), oldest first, at most `limit` of the latest. */
export function trimHistory(history: readonly DailyResult[], limit: number = HISTORY_LIMIT): readonly DailyResult[] {
  const seen = new Set<string>();
  const unique = history.filter((entry) => (seen.has(entry.date) ? false : (seen.add(entry.date), true)));
  const sorted = [...unique].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return limit <= 0 ? [] : sorted.slice(-limit);
}

/** The date of the latest win, or null. */
export const lastWinDate = (state: StreakState): LocalDate | null => {
  const last = state.history[state.history.length - 1];
  return last === undefined ? null : parseDateKey(last.date);
};

const hasWonOn = (state: StreakState, date: LocalDate): boolean => state.history.some((entry) => entry.date === dateKey(date));

/** True when a grace day may be used for `missed` (none used before, or the last one is far enough back). */
export const graceAvailable = (state: StreakState, missed: LocalDate): boolean => {
  const used = state.graceUsedOn === null ? null : parseDateKey(state.graceUsedOn);
  return used === null || dayNumber(missed) - dayNumber(used) >= GRACE_COOLDOWN_DAYS;
};

/**
 * The player's "today": the later of the device date and the latest date already seen, so a clock moved backwards
 * changes nothing (requirement 1.5). Also moves `lastSeenDate` forward when the device is ahead.
 */
export function applyLastSeen(state: StreakState, device: LocalDate): { readonly state: StreakState; readonly today: LocalDate } {
  const seen = state.lastSeenDate === null ? null : parseDateKey(state.lastSeenDate);
  if (seen === null || compareDates(device, seen) > 0) {
    return { state: { ...state, lastSeenDate: dateKey(device) }, today: device };
  }
  return { state, today: seen };
}

/**
 * The streak to show on `today`. It is kept while it can still be continued: the last win was today or yesterday, or
 * the day before yesterday with a grace day available (a win today would bridge the one missed day). Otherwise 0.
 */
export function currentStreak(state: StreakState, today: LocalDate): number {
  const last = lastWinDate(state);
  if (last === null || state.streak <= 0) return 0;
  const gap = dayNumber(today) - dayNumber(last);
  if (gap < 0 || gap <= 1) return state.streak;
  if (gap === 2 && graceAvailable(state, addDays(last, 1))) return state.streak;
  return 0;
}

/**
 * Records a win on `date`. A date that already has a win, or that is earlier than the latest win (a clock moved
 * back), changes nothing. Otherwise the streak goes up by one after a win yesterday, or after a win the day before
 * yesterday when a grace day is available (the grace day is then used), and starts again at one after any longer gap.
 */
export function recordWin(state: StreakState, date: LocalDate, result: Omit<DailyResult, 'date'>): StreakState {
  if (hasWonOn(state, date)) return state;
  const last = lastWinDate(state);
  if (last !== null && compareDates(date, last) < 0) return state;

  let streak = 1;
  let graceUsedOn = state.graceUsedOn;
  if (last !== null) {
    const gap = dayNumber(date) - dayNumber(last);
    if (gap === 1) {
      streak = state.streak + 1;
    } else if (gap === 2) {
      const missed = addDays(last, 1);
      if (graceAvailable(state, missed)) {
        streak = state.streak + 1;
        graceUsedOn = dateKey(missed);
      }
    }
  }

  const seen = state.lastSeenDate === null ? null : parseDateKey(state.lastSeenDate);
  return {
    lastSeenDate: seen === null || compareDates(date, seen) > 0 ? dateKey(date) : state.lastSeenDate,
    streak,
    bestStreak: Math.max(state.bestStreak, streak),
    graceUsedOn,
    history: trimHistory([...state.history, { date: dateKey(date), ...result }]),
  };
}
