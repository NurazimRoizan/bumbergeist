import { createLoadingModel } from './loadingModel';
import type { LoadingModel, LoadingModelOptions, LoadingView } from './loadingModel';

export interface ControllerTimers {
  set(callback: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export interface LoadingController {
  /** The work begins (only the first call counts). */
  start(): void;
  finish(): void;
  fail(): void;
  /** The current view. The same object is returned until it really changes, so it suits `useSyncExternalStore`. */
  getView(): LoadingView;
  subscribe(listener: () => void): () => void;
}

export interface LoadingControllerOptions extends LoadingModelOptions {
  /** Milliseconds on a steady clock, for example `performance.now()`. */
  now(): number;
  timers: ControllerTimers;
  /** A model to use instead of a new one (for tests). */
  model?: LoadingModel;
}

/**
 * Drives a `loadingModel` with a real clock: it re-reads the view after every call and after the model's own
 * wake-up time (the delay, the minimum time, the timeout), keeping one timer, and tells subscribers when what
 * the screen should show actually changes. Time and timers are injected, so a fake clock tests it.
 */
export function createLoadingController({ now, timers, model: given, ...modelOptions }: LoadingControllerOptions): LoadingController {
  const model = given ?? createLoadingModel(modelOptions);
  const listeners = new Set<() => void>();
  let view: LoadingView = model.view(now());
  let timer: unknown = null;

  const refresh = (): void => {
    if (timer !== null) timers.clear(timer);
    timer = null;
    const next = model.view(now());
    // What the screen shows only changes when it appears, disappears or turns into the failure message.
    if (next.visible !== view.visible || (next.phase === 'failed') !== (view.phase === 'failed')) {
      view = next;
      for (const listener of [...listeners]) listener();
    }
    if (next.wakeAt !== null) {
      timer = timers.set(() => {
        timer = null;
        refresh();
      }, Math.max(0, next.wakeAt - now()));
    }
  };

  return {
    start() {
      model.start(now());
      refresh();
    },
    finish() {
      model.finish(now());
      refresh();
    },
    fail() {
      model.fail(now());
      refresh();
    },
    getView: () => view,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
