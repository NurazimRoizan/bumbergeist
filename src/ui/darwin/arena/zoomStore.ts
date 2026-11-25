import { useSyncExternalStore } from 'react';
import { clampZoom, magnifierOn, stepZoom } from './zoom';

/**
 * The zoom level and the magnifier setting, shared by the arena and the Zoom drawer (spec `darwin-game-shell` 3.2).
 * It is a tiny store of its own, not part of `darwinStore`: it is screen state that is never saved. The pan is not
 * here at all: it changes on every drag and lives in a ref of the arena, which redraws without React.
 *
 * `tile` is the size of the tiles now drawn, published by the arena, so the drawer can tell whether the magnifier is
 * on by default.
 */
export type MagnifierSetting = 'auto' | 'on' | 'off';

export interface ZoomState {
  readonly level: number;
  readonly magnifier: MagnifierSetting;
  readonly tile: number;
}

let state: ZoomState = { level: 1, magnifier: 'auto', tile: 12 };
const listeners = new Set<() => void>();

const change = (next: Partial<ZoomState>): void => {
  const merged = { ...state, ...next };
  if (merged.level === state.level && merged.magnifier === state.magnifier && merged.tile === state.tile) return;
  state = merged;
  for (const listener of listeners) listener();
};

export const zoomStore = {
  get: (): ZoomState => state,
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  setLevel: (level: number): void => change({ level: clampZoom(level) }),
  step: (direction: 1 | -1): void => change({ level: stepZoom(state.level, direction) }),
  reset: (): void => change({ level: 1 }),
  setMagnifier: (magnifier: MagnifierSetting): void => change({ magnifier }),
  /** The M key and the toggle: on when it is off, off when it is on (by default or by choice). */
  toggleMagnifier: (): void => change({ magnifier: magnifierOn(state.magnifier, state.tile) ? 'off' : 'on' }),
  publishTile: (tile: number): void => change({ tile }),
};

export const useZoom = (): ZoomState => useSyncExternalStore(zoomStore.subscribe, zoomStore.get, zoomStore.get);
