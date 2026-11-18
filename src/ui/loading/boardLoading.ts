import { useSyncExternalStore } from 'react';
import { createLoadingController } from './loadingController';
import type { LoadingView } from './loadingModel';

/**
 * The loading of the first 3D board (home-and-settings requirement 8.4 and decision D55). It starts the moment the
 * player first enters the game screen, shows its screen at once (no delay) and ends when the canvas has drawn its
 * first frame. Later trips between home and game do not use it again, because the canvas stays mounted.
 */
export const boardLoading = createLoadingController({
  now: () => performance.now(),
  timers: { set: (callback, ms) => window.setTimeout(callback, ms), clear: (handle) => window.clearTimeout(handle as number) },
  showDelayMs: 0,
});

/** The board loading view for React. */
export const useBoardLoadingView = (): LoadingView => useSyncExternalStore(boardLoading.subscribe, boardLoading.getView);

/** True when the browser can make a WebGL context at all (checked before the canvas is mounted). */
export function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext(); // give the context back at once; the real canvas makes its own
    return gl !== null;
  } catch {
    return false;
  }
}
