import { describe, expect, it } from 'vitest';
import { HINT_1_MS, HINT_2_MS, IDLE, isWaitingToAppear, tutorialReducer } from './tutorialReducer';
import type { RunningState, TutorialEvent, TutorialState } from './tutorialReducer';
import { LESSON_1_STEPS } from './tutorialScript';
import type { Signal, TutorialStep } from './tutorialScript';

const L1 = LESSON_1_STEPS;
const ID = 'spot-and-bonk';

const sig = (...signals: Signal[]): TutorialEvent => ({ type: 'signals', signals: new Set(signals) });
const run = (state: TutorialState, events: readonly TutorialEvent[], steps = L1): TutorialState =>
  events.reduce((s, e) => tutorialReducer(s, e, steps), state);
const started = (steps = L1): TutorialState => tutorialReducer(IDLE, { type: 'start', lessonId: ID }, steps);
const stepOf = (s: TutorialState): number => {
  if (s.status !== 'running') throw new Error(`not running: ${s.status}`);
  return s.step;
};
const running = (s: TutorialState): RunningState => {
  if (s.status !== 'running') throw new Error(`not running: ${s.status}`);
  return s;
};
const idOf = (i: number): string => L1[i]?.id ?? '?';
const NEXT: TutorialEvent = { type: 'next' };
/** Lesson 1 up to the step that taps the Peek (three Next steps). */
const atTapPeek = (): TutorialState => run(started(), [NEXT, NEXT, NEXT]);

describe('a full run of lesson 1 by signals', () => {
  it('goes through all eight steps and ends done', () => {
    let s = started();
    expect(idOf(stepOf(s))).toBe('hello');
    s = run(s, [NEXT]);
    expect(idOf(stepOf(s))).toBe('territory');
    s = run(s, [NEXT, NEXT]);
    expect(idOf(stepOf(s))).toBe('tap-peek');
    s = run(s, [sig('slotSelected:1')]);
    expect(idOf(stepOf(s))).toBe('point-peek');
    // The cross closes by itself on a phone: the selection is gone and nothing goes back.
    s = run(s, [sig()]);
    expect(idOf(stepOf(s))).toBe('point-peek');
    s = run(s, [sig('beltFixed')]);
    expect(idOf(stepOf(s))).toBe('play');
    s = run(s, [sig('beltFixed', 'playbackStarted')]);
    expect(idOf(stepOf(s))).toBe('spotted');
    s = run(s, [sig('beltFixed', 'playbackStarted', 'locked')]);
    expect(idOf(stepOf(s))).toBe('spotted');
    s = run(s, [sig('beltFixed', 'playbackStarted', 'matchFinished', 'won')]);
    expect(idOf(stepOf(s))).toBe('win');
    s = run(s, [NEXT]);
    expect(s).toEqual({ status: 'done', lessonId: ID });
  });

  it('passes several steps at once when the signals are already true (an assist, or a quick child)', () => {
    const s = run(atTapPeek(), [sig('slotSelected:1', 'beltFixed', 'playbackStarted')]);
    expect(idOf(stepOf(s))).toBe('spotted');
  });

  it('ignores Next on a step that waits for a signal, and a signal on a Next step', () => {
    const s = atTapPeek();
    expect(run(s, [NEXT])).toBe(s);
    const first = started();
    expect(stepOf(run(first, [sig('beltFixed', 'playbackStarted')]))).toBe(0);
  });

  it('ignores events once done or idle', () => {
    const done = run(started(), [{ type: 'skip' }, { type: 'start', lessonId: ID }]);
    const finished: TutorialState = { status: 'done', lessonId: ID };
    expect(run(finished, [NEXT, sig('beltFixed'), { type: 'tick', dtMs: 1000 }, { type: 'skip' }])).toBe(finished);
    expect(run(IDLE, [NEXT, sig('beltFixed'), { type: 'tick', dtMs: 1000 }, { type: 'skip' }, { type: 'restart' }])).toBe(IDLE);
    expect(done.status).toBe('running');
  });
});

describe('skipping', () => {
  it('ends as skipped from every step, keeping the lesson id', () => {
    for (let i = 0; i < L1.length; i++) {
      let s = started();
      // Walk to step i with the signals a child would produce.
      const walk: TutorialEvent[] = [NEXT, NEXT, NEXT, sig('slotSelected:1'), sig('beltFixed'), sig('beltFixed', 'playbackStarted'), sig('beltFixed', 'playbackStarted', 'matchFinished')];
      s = run(s, walk.slice(0, i));
      expect(stepOf(s), `step ${i}`).toBe(i);
      expect(run(s, [{ type: 'skip' }])).toEqual({ status: 'skipped', lessonId: ID });
    }
  });
});

describe('remembered early signals', () => {
  const steps: readonly TutorialStep[] = [
    { id: 'a', anchor: 'none', text: 'A', picture: 'guide', waitFor: 'next' },
    { id: 'b', anchor: 'play', text: 'B', picture: 'play', waitFor: 'locked' },
    { id: 'c', anchor: 'lock-chip', text: 'C', picture: 'lock', waitFor: 'matchFinished' },
  ];

  it('lets a step pass at once when its momentary signal came earlier', () => {
    const s = run(started(steps), [sig('locked')], steps);
    expect(stepOf(s)).toBe(0); // a Next step does not pass by itself
    expect(running(s).remembered).toEqual(['locked']);
    expect(stepOf(run(s, [NEXT], steps))).toBe(2); // b passes at once
  });

  it('does not remember a persistent signal that has gone again', () => {
    const lost: readonly TutorialStep[] = [
      { id: 'a', anchor: 'none', text: 'A', picture: 'guide', waitFor: 'next' },
      { id: 'b', anchor: 'belt', text: 'B', picture: 'belt', waitFor: 'beltFixed' },
    ];
    const s = run(started(lost), [sig('beltFixed'), sig(), NEXT], lost);
    expect(stepOf(s)).toBe(1);
  });
});

describe('a stuck step', () => {
  it('raises the hint at 8 s and 20 s, and the assist restarts the timer', () => {
    let s = atTapPeek();
    s = run(s, [{ type: 'tick', dtMs: HINT_1_MS - 1 }]);
    expect(running(s).hint).toBe(0);
    s = run(s, [{ type: 'tick', dtMs: 1 }]);
    expect(running(s).hint).toBe(1);
    s = run(s, [{ type: 'tick', dtMs: HINT_2_MS - HINT_1_MS - 1 }]);
    expect(running(s).hint).toBe(1);
    s = run(s, [{ type: 'tick', dtMs: 1 }]);
    expect(running(s).hint).toBe(2);
    expect(running(s).sinceMs).toBe(HINT_2_MS);
    s = run(s, [{ type: 'assisted' }]);
    expect(running(s)).toMatchObject({ hint: 0, sinceMs: 0, assists: 1 });
    s = run(s, [{ type: 'tick', dtMs: HINT_2_MS }]);
    expect(running(s).hint).toBe(2); // stuck again: the assist may run again
  });

  it('restarts the timer when the signals change, not when they stay the same', () => {
    let s = run(atTapPeek(), [sig('slotSelected:1'), sig()]); // step 4 (point-peek), nothing true
    s = run(s, [{ type: 'tick', dtMs: 10_000 }]);
    expect(running(s).hint).toBe(1);
    const same = run(s, [sig()]);
    expect(running(same).hint).toBe(1);
    const changed = run(s, [sig('slotSelected:1')]);
    expect(running(changed)).toMatchObject({ hint: 0, sinceMs: 0 });
  });

  it('resets the timer on a new step', () => {
    let s = run(atTapPeek(), [{ type: 'tick', dtMs: 9000 }]);
    expect(running(s).hint).toBe(1);
    s = run(s, [sig('slotSelected:1')]);
    expect(running(s)).toMatchObject({ step: 4, hint: 0, sinceMs: 0 });
  });

  it('does not count watching the match as being stuck (no hint ring while it plays)', () => {
    const watching = run(atTapPeek(), [sig('slotSelected:1'), sig('beltFixed'), sig('beltFixed', 'playbackStarted')]);
    expect(idOf(stepOf(watching))).toBe('spotted');
    expect(run(watching, [{ type: 'tick', dtMs: 60_000 }])).toBe(watching);
  });

  it('has no timer on a Next step, and ignores bad ticks', () => {
    const first = started();
    expect(run(first, [{ type: 'tick', dtMs: 60_000 }])).toBe(first);
    const s = atTapPeek();
    expect(run(s, [{ type: 'tick', dtMs: 0 }, { type: 'tick', dtMs: -5 }])).toBe(s);
  });
});

describe('an unexpected action returns to a sensible step', () => {
  const upToPlay = (): TutorialState => run(atTapPeek(), [sig('slotSelected:1'), sig('beltFixed')]); // step 5: play

  it('Undo of the belt while waiting for Play goes back to tapping the Peek (the cross needs a selected slot)', () => {
    let s = upToPlay();
    expect(idOf(stepOf(s))).toBe('play');
    s = run(s, [sig()]);
    expect(idOf(stepOf(s))).toBe('tap-peek');
    expect(running(s).remembered).toEqual([]);
    s = run(s, [sig('slotSelected:1')]);
    expect(idOf(stepOf(s))).toBe('point-peek');
  });

  it('a reset of the match while watching goes back to the Play step, the belt still fixed', () => {
    let s = run(upToPlay(), [sig('beltFixed', 'playbackStarted')]);
    expect(idOf(stepOf(s))).toBe('spotted');
    s = run(s, [sig('beltFixed')]);
    expect(idOf(stepOf(s))).toBe('play');
  });

  it('pressing Play again on the winner banner goes back to watching', () => {
    let s = run(upToPlay(), [sig('beltFixed', 'playbackStarted', 'matchFinished', 'won')]);
    expect(idOf(stepOf(s))).toBe('win');
    s = run(s, [sig('beltFixed')]);
    expect(idOf(stepOf(s))).toBe('play');
  });

  it('a lost selection does not send the child back (the cross closes by itself)', () => {
    const s = run(atTapPeek(), [sig('slotSelected:1'), sig()]);
    expect(idOf(stepOf(s))).toBe('point-peek');
  });
});

describe('a second try after watching the start belt fail (checkpoint, appearOn)', () => {
  const steps: readonly TutorialStep[] = [
    { id: 'play', anchor: 'play', text: 'Play', picture: 'play', waitFor: 'playbackStarted' },
    { id: 'fail', anchor: 'lock-chip', text: 'Too far', picture: 'lock', waitFor: 'next', appearOn: 'tooFar' },
    { id: 'plus', anchor: 'slot-3', text: 'Plus', picture: 'plus', waitFor: 'pickerOpened', checkpoint: true },
    { id: 'add', anchor: 'card-BOOT_CHASE', text: 'Add', picture: 'sticker-BOOT_CHASE', waitFor: 'beltFixed' },
    { id: 'again', anchor: 'play', text: 'Again', picture: 'play', waitFor: 'playbackStarted' },
    { id: 'watch', anchor: 'lock-chip', text: 'Watch', picture: 'lock', waitFor: 'matchFinished' },
    { id: 'end', anchor: 'none', text: 'Win', picture: 'win', waitFor: 'next' },
  ];
  const go = (events: readonly TutorialEvent[]): TutorialState => run(started(steps), events, steps);

  it('keeps the failure step out of sight until its signal, and ignores Next meanwhile', () => {
    const s = go([sig('playbackStarted')]);
    expect(stepOf(s)).toBe(1);
    expect(isWaitingToAppear(running(s), steps)).toBe(true);
    expect(run(s, [NEXT], steps)).toBe(s);
    const shown = run(s, [sig('playbackStarted', 'tooFar')], steps);
    expect(isWaitingToAppear(running(shown), steps)).toBe(false);
    // The whiff lasts one step; the step stays shown because the signal is remembered.
    const later = run(shown, [sig('playbackStarted')], steps);
    expect(isWaitingToAppear(running(later), steps)).toBe(false);
    expect(stepOf(run(later, [NEXT], steps))).toBe(2);
  });

  it('forgets the first try at the checkpoint, and fixing the belt is not taken for an Undo', () => {
    let s = go([sig('playbackStarted'), sig('playbackStarted', 'tooFar'), NEXT]);
    expect(stepOf(s)).toBe(2);
    expect(running(s).remembered).toEqual([]);
    s = run(s, [sig('playbackStarted', 'pickerOpened')], steps);
    expect(stepOf(s)).toBe(3);
    // Adding the sticker makes a fresh match: playbackStarted is gone, but it belonged to the first try.
    s = run(s, [sig('pickerOpened', 'beltFixed')], steps);
    expect(stepOf(s)).toBe(4);
    s = run(s, [sig('pickerOpened', 'beltFixed', 'playbackStarted')], steps);
    expect(stepOf(s)).toBe(5);
  });

  it('an Undo of the fix goes back to the plus, never to before the checkpoint', () => {
    let s = go([sig('playbackStarted'), sig('playbackStarted', 'tooFar'), NEXT, sig('pickerOpened'), sig('pickerOpened', 'beltFixed')]);
    expect(stepOf(s)).toBe(4);
    s = run(s, [sig()], steps);
    expect(stepOf(s)).toBe(2);
  });

  it('a step reached by Next passes at once when its signal is already true (the cards on a wide screen)', () => {
    const s = go([sig('playbackStarted', 'pickerOpened'), sig('playbackStarted', 'pickerOpened', 'tooFar'), NEXT]);
    expect(stepOf(s)).toBe(3);
  });
});

describe('the wrong-turn nudge', () => {
  it('shows only on a step that has a nudge, and clears on progress', () => {
    let s = run(atTapPeek(), [sig('slotSelected:1')]);
    expect(idOf(stepOf(s))).toBe('point-peek');
    s = run(s, [{ type: 'signals', signals: new Set<Signal>(), wrong: true }]);
    expect(running(s).nudge).toBe(true);
    s = run(s, [{ type: 'signals', signals: new Set<Signal>(), wrong: false }]);
    expect(running(s).nudge).toBe(false);
    s = run(s, [{ type: 'signals', signals: new Set<Signal>(), wrong: true }, sig('beltFixed')]);
    expect(running(s)).toMatchObject({ step: 5, nudge: false });
    // The play step has no nudge text, so a wrong flag does nothing there.
    expect(running(run(s, [{ type: 'signals', signals: new Set<Signal>(['beltFixed']), wrong: true }])).nudge).toBe(false);
  });
});

describe('start and restart', () => {
  it('starts from any status, so How to play works after done or skipped', () => {
    for (const from of [IDLE, { status: 'done', lessonId: ID } as const, { status: 'skipped', lessonId: ID } as const]) {
      expect(tutorialReducer(from, { type: 'start', lessonId: 'far-away' }, L1)).toMatchObject({ status: 'running', lessonId: 'far-away', step: 0 });
    }
  });

  it('restart begins the same lesson again from step 1', () => {
    const mid = run(atTapPeek(), [sig('slotSelected:1')]);
    expect(run(mid, [{ type: 'restart' }])).toMatchObject({ status: 'running', lessonId: ID, step: 0, hint: 0, assists: 0, remembered: [] });
    const skipped: TutorialState = { status: 'skipped', lessonId: ID };
    expect(run(skipped, [{ type: 'restart' }])).toMatchObject({ status: 'running', step: 0 });
  });

  it('does nothing with an empty script', () => {
    expect(tutorialReducer(IDLE, { type: 'start', lessonId: ID }, [])).toBe(IDLE);
  });
});
