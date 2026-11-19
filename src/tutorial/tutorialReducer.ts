import { isWatching } from './tutorialScript';
import type { Signal, TutorialStep } from './tutorialScript';

/**
 * The tutorial's state machine for ONE lesson (tutorial requirement 5.1, design sections 5 and 13). Pure: the
 * lesson's steps are passed in with every call, there is no clock and no store. The thin layer around it
 * (`tutorialController.ts`) turns store changes into `signals` events, sends `tick`s while a lesson runs, runs a step's
 * assist when `hint` reaches 2, and pauses the match when a step appears on a signal.
 */

/** Seconds of no progress before the hand pulses and the text repeats, then before the assist runs (requirement 3.3). */
export const HINT_1_MS = 8000;
export const HINT_2_MS = 20000;

export type Hint = 0 | 1 | 2;

export interface RunningState {
  readonly status: 'running';
  readonly lessonId: string;
  /** Index into the lesson's steps. */
  readonly step: number;
  /** Time on this step without progress. */
  readonly sinceMs: number;
  readonly hint: Hint;
  /** Momentary signals seen in this try, so a step after them can pass (or appear) at once. */
  readonly remembered: readonly Signal[];
  /** The signals that were true at the last `signals` event (sorted); a change counts as progress. */
  readonly current: readonly Signal[];
  /** The child did something that does not help (the step's `nudge` text shows). */
  readonly nudge: boolean;
  /** How many times an assist has run for the child in this lesson. */
  readonly assists: number;
}

export type TutorialState =
  | { readonly status: 'idle' }
  | RunningState
  | { readonly status: 'done'; readonly lessonId: string }
  | { readonly status: 'skipped'; readonly lessonId: string };

export type TutorialEvent =
  | { readonly type: 'start'; readonly lessonId: string }
  /** Every signal that is true right now (not only the new ones), and whether the child's last edit was a wrong turn. */
  | { readonly type: 'signals'; readonly signals: ReadonlySet<Signal>; readonly wrong?: boolean }
  | { readonly type: 'next' }
  | { readonly type: 'tick'; readonly dtMs: number }
  /** The assist for the current step has been run; the timer starts again. */
  | { readonly type: 'assisted' }
  | { readonly type: 'skip' }
  | { readonly type: 'restart' };

export const IDLE: TutorialState = { status: 'idle' };

/** A signal that is only true for a moment or while something is open; it is remembered, not required to stay true. */
export const isMomentary = (signal: Signal): boolean =>
  signal === 'locked' ||
  signal === 'tooFar' ||
  signal === 'nothingSpotted' ||
  signal === 'bonked' ||
  signal === 'pickerOpened' ||
  signal.startsWith('slotSelected:');

/** True when a step that appears on a signal has not appeared yet (the child is still watching). */
export const isWaitingToAppear = (state: RunningState, steps: readonly TutorialStep[]): boolean => {
  const appearOn = steps[state.step]?.appearOn;
  return appearOn !== undefined && !state.remembered.includes(appearOn) && !state.current.includes(appearOn);
};

const sorted = (signals: Iterable<Signal>): Signal[] => [...signals].sort();
const sameList = (a: readonly Signal[], b: readonly Signal[]): boolean => a.length === b.length && a.every((s, i) => s === b[i]);

const begin = (lessonId: string): RunningState => ({
  status: 'running',
  lessonId,
  step: 0,
  sinceMs: 0,
  hint: 0,
  remembered: [],
  current: [],
  nudge: false,
  assists: 0,
});

/** The first step of the try the step `index` belongs to (the last checkpoint at or before it, else 0). */
const tryStart = (steps: readonly TutorialStep[], index: number): number => {
  for (let i = index; i > 0; i--) if (steps[i]?.checkpoint === true) return i;
  return 0;
};

/** Moves on from the current step: the next one, or `done` after the last. A checkpoint forgets the first try. */
const advanceOne = (state: RunningState, steps: readonly TutorialStep[]): RunningState | TutorialState => {
  if (state.step + 1 >= steps.length) return { status: 'done', lessonId: state.lessonId };
  const next = state.step + 1;
  const fresh = steps[next]?.checkpoint === true;
  return { ...state, step: next, sinceMs: 0, hint: 0, nudge: false, remembered: fresh ? [] : state.remembered };
};

/** Passes every step whose signal is available now, stopping at a Next step or one that still waits. */
const passWaiting = (state: RunningState, steps: readonly TutorialStep[]): RunningState | TutorialState => {
  let current: RunningState = state;
  for (;;) {
    const step = steps[current.step];
    if (step === undefined || step.waitFor === 'next') return current;
    const available = new Set<Signal>([...current.current, ...current.remembered]);
    if (!available.has(step.waitFor)) return current;
    const moved = advanceOne(current, steps);
    if (moved.status !== 'running') return moved;
    current = moved;
  }
};

/**
 * When a signal that should still hold has gone (Undo or Reset took the belt back, the match was reset), the step to
 * return to; null when nothing was lost. Only the current try is looked at, so the reset that comes with fixing the
 * belt after watching it fail is not taken for an Undo. The steps just before the lost one that wait for something
 * momentary (a slot selection, the picker) come along, because the later step's control only exists after them.
 */
const regressTarget = (state: RunningState, steps: readonly TutorialStep[], signals: ReadonlySet<Signal>): number | null => {
  const first = tryStart(steps, state.step);
  for (let j = first; j < state.step; j++) {
    const wait = steps[j]?.waitFor;
    if (wait === undefined || wait === 'next' || isMomentary(wait) || signals.has(wait)) continue;
    let target = j;
    while (target > first) {
      const before = steps[target - 1]?.waitFor;
      if (before === undefined || before === 'next' || !isMomentary(before)) break;
      target -= 1;
    }
    return target;
  }
  return null;
};

export function tutorialReducer(state: TutorialState, event: TutorialEvent, steps: readonly TutorialStep[]): TutorialState {
  switch (event.type) {
    case 'start':
      return steps.length === 0 ? state : begin(event.lessonId);

    case 'restart':
      return state.status === 'idle' || steps.length === 0 ? state : begin(state.lessonId);

    case 'skip':
      return state.status === 'running' ? { status: 'skipped', lessonId: state.lessonId } : state;

    case 'next': {
      if (state.status !== 'running') return state;
      if (steps[state.step]?.waitFor !== 'next') return state; // only a Next step takes a tap
      if (isWaitingToAppear(state, steps)) return state; // nothing to tap yet: the child is watching
      const moved = advanceOne(state, steps);
      if (moved.status !== 'running') return moved;
      return passWaiting(moved, steps);
    }

    case 'tick': {
      if (state.status !== 'running' || event.dtMs <= 0) return state;
      const step = steps[state.step];
      // A Next step has no timer (the child taps when ready), and neither has watching the match play out.
      if (step === undefined || step.waitFor === 'next' || isWatching(step)) return state;
      const sinceMs = state.sinceMs + event.dtMs;
      const hint: Hint = sinceMs >= HINT_2_MS ? 2 : sinceMs >= HINT_1_MS ? 1 : 0;
      return hint === state.hint && sinceMs === state.sinceMs ? state : { ...state, sinceMs, hint: hint > state.hint ? hint : state.hint };
    }

    case 'assisted':
      return state.status === 'running' ? { ...state, sinceMs: 0, hint: 0, assists: state.assists + 1 } : state;

    case 'signals': {
      if (state.status !== 'running') return state;
      const now = sorted(event.signals);
      let current: RunningState = state;

      const back = regressTarget(current, steps, event.signals);
      if (back !== null) {
        current = { ...current, step: back, sinceMs: 0, hint: 0, remembered: [], nudge: false, current: now };
      } else if (!sameList(now, current.current)) {
        // Something changed: that counts as progress for the stuck timer.
        current = { ...current, sinceMs: 0, hint: 0, current: now };
      }

      const remembered = new Set<Signal>(current.remembered);
      for (const signal of now) if (isMomentary(signal)) remembered.add(signal);
      if (remembered.size !== current.remembered.length) current = { ...current, remembered: sorted(remembered) };

      const moved = passWaiting(current, steps);
      if (moved.status !== 'running') return moved;
      const wrong = event.wrong === true && steps[moved.step]?.nudge !== undefined;
      return moved.nudge === wrong ? moved : { ...moved, nudge: wrong };
    }
  }
}
