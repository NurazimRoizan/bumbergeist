/**
 * The deliberate action behind "Reset saved data" (home-and-settings requirement 4.3): press and hold for about a
 * second, or, for keyboards and screen readers, press once to arm and once more within a few seconds. A plain tap
 * does nothing except show how to confirm. Pure and driven by injectable timers, so a fake clock tests it.
 */
export const HOLD_MS = 1000;
export const ARM_MS = 3000;

export type HoldState =
  /** Nothing going on. */
  | 'idle'
  /** The pointer is down; the ring fills. */
  | 'holding'
  /** The hold was let go too early: show how to confirm. */
  | 'hint'
  /** The keyboard armed it: the next press confirms. */
  | 'armed';

export interface HoldTimers {
  set(callback: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export interface HoldConfirmOptions {
  onConfirm(): void;
  timers: HoldTimers;
  holdMs?: number;
  armMs?: number;
}

export interface HoldConfirm {
  getState(): HoldState;
  subscribe(listener: () => void): () => void;
  /** The pointer went down on the button. */
  pressStart(): void;
  /** The pointer was lifted on the button: too early, so it shows the hint. */
  pressEnd(): void;
  /** The pointer left or the touch was cancelled: back to idle without a hint. */
  cancel(): void;
  /** Enter, Space or an assistive-technology click: the first arms, the second (in time) confirms. */
  keyActivate(): void;
  dispose(): void;
}

export function createHoldConfirm({ onConfirm, timers, holdMs = HOLD_MS, armMs = ARM_MS }: HoldConfirmOptions): HoldConfirm {
  let state: HoldState = 'idle';
  let timer: unknown = null;
  const listeners = new Set<() => void>();

  const stopTimer = (): void => {
    if (timer !== null) timers.clear(timer);
    timer = null;
  };
  const enter = (next: HoldState, after?: { ms: number; then: () => void }): void => {
    stopTimer();
    if (after) {
      timer = timers.set(() => {
        timer = null;
        after.then();
      }, after.ms);
    }
    if (next !== state) {
      state = next;
      for (const listener of [...listeners]) listener();
    }
  };
  const toIdle = (): void => enter('idle');
  const confirm = (): void => {
    toIdle();
    onConfirm();
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    pressStart() {
      if (state === 'holding') return;
      enter('holding', { ms: holdMs, then: confirm });
    },
    pressEnd() {
      if (state !== 'holding') return;
      enter('hint', { ms: armMs, then: toIdle });
    },
    cancel() {
      if (state === 'holding') toIdle();
    },
    keyActivate() {
      if (state === 'armed') confirm();
      else if (state !== 'holding') enter('armed', { ms: armMs, then: toIdle });
    },
    dispose() {
      stopTimer(); // the listeners go with their own unsubscribe, so a remount (React's development double run) keeps working
    },
  };
}
