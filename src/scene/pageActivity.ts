/**
 * Whether the game screen's ambient motion should be running (home-and-settings requirement 1.4, design section 3).
 * The motion (flame flicker, ambient particles, the sky and its atmosphere) stops for two reasons: the browser
 * tab is hidden, or the game screen is covered by the home screen. Each loop used to listen for
 * `visibilitychange` on its own; they now ask this module, which adds the second reason.
 *
 * The shell calls `setGameScreenHidden`. Nothing here is React state, so no render is triggered.
 */
let gameScreenHidden = false;
const listeners = new Set<() => void>();

const notify = (): void => {
  for (const listener of [...listeners]) listener();
};

/** True while the home screen covers the game screen. */
export const isGameScreenHidden = (): boolean => gameScreenHidden;

/** True when the ambient loops should be paused. */
export const isPageIdle = (): boolean => (typeof document !== 'undefined' && document.hidden) || gameScreenHidden;

/** The shell calls this when the home screen covers the game screen (true) or leaves it (false). */
export const setGameScreenHidden = (hidden: boolean): void => {
  if (hidden === gameScreenHidden) return;
  gameScreenHidden = hidden;
  notify();
};

/** Calls `listener` whenever `isPageIdle()` may have changed. Returns the unsubscribe function. */
export const onPageIdleChange = (listener: () => void): (() => void) => {
  listeners.add(listener);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', listener);
  return () => {
    listeners.delete(listener);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', listener);
  };
};
