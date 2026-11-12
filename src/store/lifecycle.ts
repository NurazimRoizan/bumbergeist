import type { GameStore } from './useGameStore';

/** The slice of a store the lifecycle needs; keeps this module testable without a DOM. */
export interface PlaybackStoreLike {
  getState(): Pick<GameStore, 'playback' | 'pause' | 'stopClock'>;
}

/** The slice of `document` the lifecycle needs. */
export interface VisibilityDocLike {
  readonly hidden: boolean;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

/**
 * Auto-pauses playback when the tab is hidden. The returned function detaches
 * the listener, pauses a running match and stops the clock (call on unmount),
 * so no ticks can happen after the UI is gone.
 */
export const attachPlaybackLifecycle = (
  store: PlaybackStoreLike,
  doc: VisibilityDocLike,
): (() => void) => {
  const onVisibilityChange = (): void => {
    const state = store.getState();
    if (doc.hidden && state.playback === 'playing') state.pause();
  };
  doc.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    doc.removeEventListener('visibilitychange', onVisibilityChange);
    const state = store.getState();
    state.pause(); // keeps `playback` consistent with the stopped clock
    state.stopClock();
  };
};
