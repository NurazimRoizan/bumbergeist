import { createDarwinStorage } from './darwinStorage';
import { registerDarwinHooks } from './darwinResetHook';
import { createDarwinStore } from './darwinStore';
import { createRunner, type RunnerClock } from './darwinRunner';
import { DEFAULT_PROTECTED_LIMIT, presetById } from '../core/darwin';
import type { GameEvent } from '../core/darwin';
import { createSafeStorage, getBrowserStorage } from './keyValueStorage';
import { useScreenStore } from './screenStore';

/**
 * The live Darwin 1961 store and runner of the app (the browser wiring of `darwinStore.ts` and `darwinRunner.ts`).
 * This module is only loaded with the Darwin screen's chunk. Leaving the screen pauses the game and keeps it.
 */

const browserClock: RunnerClock = {
  now: () => performance.now(),
  requestFrame: (callback) => requestAnimationFrame(callback),
  cancelFrame: (handle) => cancelAnimationFrame(handle),
};

export const useDarwinStore = createDarwinStore({
  storage: createDarwinStorage(createSafeStorage(getBrowserStorage())),
  random: Math.random,
  now: Date.now,
  template: presetById('replicator').source(DEFAULT_PROTECTED_LIMIT),
});

/** Listeners for "the game changed, redraw" (the arena view). Called outside React, never sets state by itself. */
const tickListeners = new Set<() => void>();
export const onDarwinTick = (listener: () => void): (() => void) => {
  tickListeners.add(listener);
  return () => void tickListeners.delete(listener);
};

/** Listeners for every engine event as it happens (the arena's effects, sound). Never sets state by itself. */
const eventListeners = new Set<(event: GameEvent) => void>();
export const onDarwinEvent = (listener: (event: GameEvent) => void): (() => void) => {
  eventListeners.add(listener);
  return () => void eventListeners.delete(listener);
};

export const darwinRunner = createRunner({
  clock: browserClock,
  publish: (patch) => useDarwinStore.getState().setView(patch),
  onTick: () => {
    for (const listener of tickListeners) listener();
  },
  onEvent: (event) => {
    for (const listener of eventListeners) listener(event);
  },
});

useDarwinStore.subscribe(
  (state) => state.pauseOn,
  (kinds) => darwinRunner.setPauseOn(new Set(kinds)),
);
useDarwinStore.subscribe(
  (state) => state.recordProbes,
  (on) => darwinRunner.setRecordProbes(on),
);

useScreenStore.subscribe((state, previous) => {
  if (previous.screen === 'darwin' && state.screen !== 'darwin') darwinRunner.pause();
});

registerDarwinHooks({
  reset() {
    darwinRunner.dispose();
    useDarwinStore.getState().reset();
  },
  inProgress: () => darwinRunner.session !== null && darwinRunner.status !== 'finished',
  pause() {
    const running = darwinRunner.status === 'running';
    darwinRunner.pause();
    return running;
  },
  resume: () => darwinRunner.play(),
});
