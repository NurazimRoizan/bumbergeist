/**
 * Interval driver for the playback loop. Pure TypeScript (no React/DOM), with an
 * injectable timer so tests can use fake timers or a spy.
 */

export interface ClockTimer {
  setInterval(handler: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

export interface Clock {
  /** Starts ticking every `ms`. Always stops any previous interval first. */
  start(ms: number, onTick: () => void): void;
  /** Stops ticking. Safe to call when already stopped. */
  stop(): void;
  isRunning(): boolean;
}

const defaultTimer: ClockTimer = {
  setInterval: (handler, ms) => globalThis.setInterval(handler, ms),
  clearInterval: (handle) => globalThis.clearInterval(handle as ReturnType<typeof setInterval>),
};

export const createClock = (timer: ClockTimer = defaultTimer): Clock => {
  let handle: unknown = null;
  let running = false;

  const stop = (): void => {
    if (running) {
      timer.clearInterval(handle);
      handle = null;
      running = false;
    }
  };

  return {
    start(ms, onTick) {
      stop(); // guarantees at most one active interval
      handle = timer.setInterval(onTick, ms);
      running = true;
    },
    stop,
    isRunning: () => running,
  };
};
