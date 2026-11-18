/**
 * When the loading screen shows, how long it stays and when it gives up (home-and-settings requirements 8.5 and
 * 8.6). Pure: the time is always passed in (milliseconds on any steady clock, such as `performance.now()`), so a
 * fake clock tests every path. One model per thing being waited for (the app start, the first board).
 *
 * Rules, all from named constants:
 * - Work that ends within `LOADING_SHOW_DELAY_MS` never shows the screen (no flash on a fast load).
 * - Once shown, the screen stays at least `LOADING_MIN_SHOW_MS` (no flicker), even if the work ends sooner.
 * - A failure, or work that takes longer than `LOADING_TIMEOUT_MS`, shows the failure message at once. That is
 *   the end state: only a reload leaves it.
 */

export const LOADING_SHOW_DELAY_MS = 300;
export const LOADING_MIN_SHOW_MS = 600;
export const LOADING_TIMEOUT_MS = 20_000;
/** How long the app start waits for the display font before going on without it (requirement 8.3). */
export const FONT_WAIT_LIMIT_MS = 3000;
/** The fade-out of the loading screen (requirement 8.3). */
export const LOADING_FADE_OUT_MS = 250;

export type LoadingPhase =
  /** `start` has not been called. Nothing shows. */
  | 'idle'
  /** Working, but not for long enough yet to show anything. */
  | 'waiting'
  /** The loading picture is on screen (the work may be finished and the minimum time still running). */
  | 'shown'
  /** The work is done and nothing shows (or never showed). */
  | 'ready'
  /** Something went wrong or it took too long: the friendly message and Try again show. */
  | 'failed';

export interface LoadingView {
  readonly phase: LoadingPhase;
  /** True when the loading picture or the failure message should be on screen. */
  readonly visible: boolean;
  /** The next time this view can change by itself (for one timer), or null when it only changes by a call. */
  readonly wakeAt: number | null;
}

export interface LoadingModel {
  /** The work begins. Only the first call counts. */
  start(now: number): void;
  /** The work is done. Only the first call counts. */
  finish(now: number): void;
  /** The work cannot be done (no WebGL, a lost context, a script error). Only the first call counts. */
  fail(now: number): void;
  view(now: number): LoadingView;
}

export interface LoadingModelOptions {
  /** How long the work may run before the picture shows. 0 shows it at once (the first board, D55). */
  showDelayMs?: number;
}

export function createLoadingModel({ showDelayMs = LOADING_SHOW_DELAY_MS }: LoadingModelOptions = {}): LoadingModel {
  let startedAt: number | null = null;
  let finishedAt: number | null = null;
  let failedAt: number | null = null;

  return {
    start(now) {
      startedAt ??= now;
    },
    finish(now) {
      finishedAt ??= now;
    },
    fail(now) {
      failedAt ??= now;
    },
    view(now) {
      if (startedAt === null || now < startedAt) return { phase: 'idle', visible: false, wakeAt: null };

      const showFrom = startedAt + showDelayMs;
      const timeoutAt = startedAt + LOADING_TIMEOUT_MS;
      // Only events that have already happened at `now` count.
      const finished = finishedAt !== null && finishedAt <= now ? finishedAt : null;
      const failed = failedAt !== null && failedAt <= now ? failedAt : null;

      // A failure, or a timeout that came before the finish, ends in the message.
      const timedOut = timeoutAt <= now && (finished === null || finished > timeoutAt);
      if (failed !== null || timedOut) return { phase: 'failed', visible: true, wakeAt: null };

      if (finished === null) {
        if (now < showFrom) return { phase: 'waiting', visible: false, wakeAt: Math.min(showFrom, timeoutAt) };
        return { phase: 'shown', visible: true, wakeAt: timeoutAt };
      }

      // Finished. A load that ended before the delay never showed anything (with no delay, one that ends at once).
      if (finished <= showFrom) return { phase: 'ready', visible: false, wakeAt: null };
      const hideAt = Math.max(finished, showFrom + LOADING_MIN_SHOW_MS);
      if (now < hideAt) return { phase: 'shown', visible: true, wakeAt: hideAt };
      return { phase: 'ready', visible: false, wakeAt: null };
    },
  };
}
