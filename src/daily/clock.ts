import { localDateOf } from './dates';
import type { LocalDate } from './dates';

/**
 * The date edge (daily-puzzle requirement 4.7, decision D97). This is the one place that asks the device for the
 * date, and it asks through `now`, so tests pass a fake. It also watches for the day to change while the app stays
 * open: a timer for the next local midnight, set again after every firing and every time the tab becomes visible
 * (a phone that slept through midnight does not run its timers on time). No React and no stores.
 */

/** The timers the watcher uses; `setTimeout` and `clearTimeout` satisfy it. */
export interface DailyTimer {
  setTimeout(handler: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** The slice of `document` the watcher needs. */
export interface DailyVisibilityDoc {
  readonly hidden: boolean;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

export interface DailyClockDeps {
  /** The device's current moment. Default: `new Date()`. */
  readonly now?: () => Date;
  readonly timer?: DailyTimer;
  /** Omit (or pass null) where there is no `document`; the midnight timer still runs. */
  readonly doc?: DailyVisibilityDoc | null;
}

export interface DailyClock {
  /** The device's local date now. */
  today(): LocalDate;
  /**
   * Calls `onChange(date)` whenever the local date is no longer the one it last reported (at midnight, or when the
   * tab becomes visible after midnight). Returns the function that stops watching.
   */
  watch(onChange: (date: LocalDate) => void): () => void;
}

/** Wait this long past midnight, so a timer that fires a hair early still lands on the new day. */
export const MIDNIGHT_MARGIN_MS = 1000;

/** Milliseconds from `now` to the next local midnight (23 or 25 hours across a daylight-saving change, the right answer either way). */
export const msUntilNextMidnight = (now: Date): number =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();

const browserDoc = (): DailyVisibilityDoc | null => (typeof document === 'undefined' ? null : document);

const defaultTimer: DailyTimer = {
  setTimeout: (handler, ms) => globalThis.setTimeout(handler, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export function createDailyClock({ now = () => new Date(), timer = defaultTimer, doc }: DailyClockDeps = {}): DailyClock {
  const today = (): LocalDate => localDateOf(now());
  const visibility = doc === undefined ? browserDoc() : doc;

  return {
    today,
    watch(onChange) {
      let reported = today();
      let handle: unknown = null;
      let stopped = false;

      const check = (): void => {
        const current = today();
        if (current.year !== reported.year || current.month !== reported.month || current.day !== reported.day) {
          reported = current;
          onChange(current);
        }
      };
      const schedule = (): void => {
        if (handle !== null) timer.clearTimeout(handle);
        handle = timer.setTimeout(() => {
          handle = null;
          if (stopped) return;
          check();
          schedule();
        }, msUntilNextMidnight(now()) + MIDNIGHT_MARGIN_MS);
      };
      const onVisible = (): void => {
        if (stopped || (visibility !== null && visibility.hidden)) return;
        check();
        schedule();
      };

      schedule();
      visibility?.addEventListener('visibilitychange', onVisible);
      return () => {
        stopped = true;
        if (handle !== null) timer.clearTimeout(handle);
        handle = null;
        visibility?.removeEventListener('visibilitychange', onVisible);
      };
    },
  };
}