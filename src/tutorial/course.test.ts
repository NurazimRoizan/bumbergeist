import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toBeltKey } from '../store/beltModel';
import { createClock } from '../store/clock';
import { createEditorStore } from '../store/editorStore';
import { createScreenStore } from '../store/screenStore';
import { createGameStore } from '../store/useGameStore';
import { lintScript } from './scriptLint';
import { nextLessonId, stepsFor } from './lessonScripts';
import { LESSON_PLANS } from './tutorialBelts';
import { createTutorialController } from './tutorialController';
import { isWaitingToAppear } from './tutorialReducer';
import { createTutorialStore } from './tutorialStore';
import { createTutorialStorage } from './tutorialStorage';
import type { TutorialStep } from './tutorialScript';

/**
 * The whole course (tutorial requirement 11, D73) played through the real stores and the real engine, the way a child
 * would play it: every Next is tapped, and every step that needs the child to do something is done by the same store
 * action a tap makes. Phone and wide layouts differ (the picker panel, the direction cross), so both are played.
 */

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

const rig = (phone: boolean) => {
  const game = createGameStore(createClock());
  const editor = createEditorStore();
  const screen = createScreenStore('home');
  const tutorial = createTutorialStore();
  const controller = createTutorialController({
    tutorial,
    game,
    editor,
    screen,
    campaign: { startNext: () => true },
    storage: createTutorialStorage(memory()),
    isPhone: () => phone,
    playSound: () => undefined,
    timers: { set: (cb, ms) => setInterval(cb, ms), clear: (h) => clearInterval(h as ReturnType<typeof setInterval>) },
    now: () => Date.now(),
  });
  const stop = controller.attach();
  return { game, editor, tutorial, controller, stop };
};

/** Does what the child would do on this step. */
const act = (r: ReturnType<typeof rig>, step: TutorialStep, fixedKey: string, phone: boolean): void => {
  const g = r.game.getState();
  if (step.waitFor === 'next') return r.controller.next();
  if (step.waitFor.startsWith('slotSelected:')) {
    const index = Number(step.waitFor.split(':')[1]) - 1;
    r.editor.getState().select({ index, matchId: g.matchId, species: 'PLAYER' }, { wobble: true, direction: phone });
  } else if (step.waitFor === 'pickerOpened') {
    r.editor.getState().openPicker();
  } else if (step.waitFor === 'beltFixed') {
    const plan = LESSON_PLANS.find((p) => toBeltKey(p.fixedBelt) === fixedKey);
    if (plan) g.setPlayerBelt(plan.fixedBelt);
  } else if (step.waitFor === 'playbackStarted') {
    g.play();
  }
  // matchFinished: the match plays on by itself.
};

describe('every lesson script', () => {
  it.each(LESSON_PLANS.map((p) => [p.id] as const))('%s passes the script lint', (id) => {
    expect(lintScript(stepsFor(id))).toEqual([]);
  });

  it('every step that asks the child to watch the match also lights up the board', () => {
    for (const plan of LESSON_PLANS) {
      for (const s of stepsFor(plan.id)) {
        if (s.waitFor === 'matchFinished' || s.appearOn !== undefined) expect(s.alsoSpot, `${plan.id} ${s.id}`).toBe('arena');
      }
    }
  });

  it('the course goes 1 to 5 by "Next lesson", and stops after the last', () => {
    expect(LESSON_PLANS.map((p) => nextLessonId(p.id))).toEqual(['far-away', 'close-by', 'make-more', 'hide', null]);
  });

  it('a lesson that fixes the belt after watching it fail starts a new try there (checkpoint)', () => {
    for (const id of ['far-away', 'close-by', 'hide']) {
      const steps = stepsFor(id);
      const appear = steps.findIndex((s) => s.appearOn !== undefined);
      const checkpoint = steps.findIndex((s) => s.checkpoint === true);
      expect(appear, id).toBeGreaterThan(0);
      expect(checkpoint, id).toBe(appear + 1);
    }
  });
});

describe.each([['phone', true], ['wide', false]] as const)('the whole course on a %s', (_name, phone) => {
  it.each(LESSON_PLANS.map((p) => [p.id, p] as const))('%s plays from the first step to done', (id, plan) => {
    const r = rig(phone);
    expect(r.controller.start(id)).toBe(true);
    const steps = stepsFor(id);
    const fixedKey = toBeltKey(plan.fixedBelt);
    const seen: string[] = [];
    let pausedForFailure = false;

    for (let guard = 0; guard < 400; guard++) {
      const state = r.tutorial.getState().run;
      if (state.status !== 'running') break;
      const step = steps[state.step];
      if (step === undefined) break;
      if (seen[seen.length - 1] !== step.id) seen.push(step.id);
      if (isWaitingToAppear(state, steps)) {
        vi.advanceTimersByTime(600); // watch the starting belt fail
        continue;
      }
      if (step.appearOn !== undefined && r.game.getState().playback !== 'playing') pausedForFailure = true;
      if (step.waitFor === 'matchFinished') {
        vi.advanceTimersByTime(600);
        continue;
      }
      act(r, step, fixedKey, phone);
      vi.advanceTimersByTime(50);
    }

    const end = r.tutorial.getState();
    expect(end.run, id).toEqual({ status: 'done', lessonId: id });
    // The Critter stayed in the middle through the belt edits (no fallback to the default layout in the store).
    expect(r.game.getState().startHead.PLAYER, `${id} start cell after the fix`).toBe(plan.match.playerHead);
    expect(end.progress[plan.id]).toBe('done');
    // On a wide screen the sticker cards are always shown, so "Tap the plus!" passes by itself and is never shown.
    const expected = steps.filter((s) => phone || s.waitFor !== 'pickerOpened').map((s) => s.id);
    expect(seen, `${id}: every step was shown in order`).toEqual(expected);
    expect(toBeltKey(r.game.getState().sim.species.PLAYER.belt.map((b) => ({ type: b.type, direction: b.direction })))).toBe(fixedKey);
    if (steps.some((s) => s.appearOn !== undefined)) expect(pausedForFailure, `${id}: the match paused when the failure showed`).toBe(true);
    expect(r.editor.getState().selection, `${id}: no slot is left selected over the board`).toBeNull();
    r.stop();
  });
});

describe('Next lesson (D64)', () => {
  it('ends lesson 1 as done and starts lesson 2 on its board, keeping what the player had before the course', () => {
    const r = rig(false);
    r.game.getState().selectOpponent('CUSTOM');
    r.controller.start('spot-and-bonk');
    const snapshot = r.tutorial.getState().snapshot;
    // Not on the last step yet: nothing happens.
    expect(r.controller.nextLesson()).toBe(false);
    r.tutorial.setState({ run: { ...(r.tutorial.getState().run as Extract<ReturnType<typeof r.tutorial.getState>['run'], { status: 'running' }>), step: stepsFor('spot-and-bonk').length - 1 } });
    expect(r.controller.nextLesson()).toBe(true);
    const s = r.tutorial.getState();
    expect(s.progress['spot-and-bonk']).toBe('done');
    expect(s.run).toMatchObject({ status: 'running', lessonId: 'far-away', step: 0 });
    expect(r.game.getState().lessonName).toBe('Far away');
    expect(s.snapshot?.opponent).toBe(snapshot?.opponent);
    expect(s.snapshot?.finished).toBe(false);
    r.controller.skip();
    expect(r.game.getState().opponentId).toBe('CUSTOM'); // a skip in lesson 2 still goes back to before the course
    r.stop();
  });
});
