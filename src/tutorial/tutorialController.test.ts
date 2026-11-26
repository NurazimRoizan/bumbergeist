import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CueName } from '../audio';
import { createClock } from '../store/clock';
import { createEditorStore } from '../store/editorStore';
import { createScreenStore } from '../store/screenStore';
import { createGameStore } from '../store/useGameStore';
import { createTutorialController } from './tutorialController';
import type { TutorialController } from './tutorialController';
import { FIXED_BELT, START_BELT } from './tutorialBelts';
import { HINT_2_MS } from './tutorialReducer';
import { createTutorialStore } from './tutorialStore';
import { createTutorialStorage, TUTORIAL_STORAGE_KEY } from './tutorialStorage';
import type { BeltEntry } from '../core';
import { LEVELS } from '../campaign/levels';

/** Two campaign levels for the board before a lesson (the old preset Levels are gone, D115). */
const C1 = LEVELS[0]!;
const C2 = LEVELS[1]!;

const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

const make = (options: { phone?: boolean } = {}) => {
  const game = createGameStore(createClock());
  const editor = createEditorStore();
  const screen = createScreenStore('home');
  const tutorial = createTutorialStore();
  const storeData = memory();
  const sounds: CueName[] = [];
  /** How often the next campaign level was asked for (a lesson with nothing of the player's own to put back). */
  const nextLevel = { calls: 0 };
  const controller: TutorialController = createTutorialController({
    tutorial,
    game,
    editor,
    screen,
    campaign: {
      startNext: () => {
        nextLevel.calls += 1;
        game.getState().selectCampaignLevel(C1.match, C1.startBelt, C1.id);
        return true;
      },
    },
    storage: createTutorialStorage(storeData),
    isPhone: () => options.phone ?? false,
    playSound: (cue) => void sounds.push(cue),
    timers: { set: (cb, ms) => setInterval(cb, ms), clear: (h) => clearInterval(h as ReturnType<typeof setInterval>) },
    now: () => Date.now(),
  });
  const stop = controller.attach();
  return { game, editor, screen, tutorial, storeData, sounds, controller, stop, nextLevel };
};
type Rig = ReturnType<typeof make>;

const stepIndex = (rig: Rig): number => {
  const run = rig.tutorial.getState().run;
  if (run.status !== 'running') throw new Error(`not running: ${run.status}`);
  return run.step;
};
const types = (rig: Rig): string[] => rig.game.getState().sim.species.PLAYER.belt.map((b) => `${b.type}:${b.direction}`);
const beltOf = (belt: readonly BeltEntry[]): string[] => belt.map((b) => `${b.type}:${b.direction}`);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('starting a lesson', () => {
  it('puts lesson 1 on the board, goes to the game screen and clears the editor', () => {
    const rig = make();
    rig.editor.getState().openPicker();
    rig.editor.getState().showNotice('old');
    expect(rig.controller.start('spot-and-bonk')).toBe(true);
    const g = rig.game.getState();
    expect(g.opponentId).toBe('LESSON');
    expect(g.lessonName).toBe('Spot and bonk');
    expect(types(rig)).toEqual(beltOf(START_BELT));
    expect(rig.screen.getState().screen).toBe('game');
    expect(rig.tutorial.getState().run).toMatchObject({ status: 'running', lessonId: 'spot-and-bonk', step: 0 });
    expect(rig.editor.getState().pickerOpen).toBe(false);
    expect(rig.editor.getState().notice).toBeNull();
    expect(vi.getTimerCount()).toBe(1); // the stuck timer
    rig.stop();
  });

  it('refuses an unknown lesson and changes nothing', () => {
    const rig = make();
    const matchId = rig.game.getState().matchId;
    expect(rig.controller.start('nope')).toBe(false);
    expect(rig.game.getState().matchId).toBe(matchId);
    expect(rig.tutorial.getState().run.status).toBe('idle');
    expect(rig.screen.getState().screen).toBe('home');
    rig.stop();
  });
});

describe('a whole lesson played through the stores (task 2.4)', () => {
  it('goes step by step to done, saves it, and goes home with the belt kept and the level back', () => {
    const rig = make();
    rig.game.getState().selectCampaignLevel(C2.match, C2.startBelt, C2.id);
    rig.game.getState().setPlayerBelt([{ type: 'PEEK_FAR', direction: 'LEFT' }, { type: 'CLONE_EGG', direction: 'UP' }, { type: 'BONK_HAMMER', direction: 'UP' }]);
    rig.controller.start('spot-and-bonk');

    for (let i = 0; i < 3; i++) rig.controller.next();
    expect(stepIndex(rig)).toBe(3); // tap the Peek
    rig.editor.getState().select({ index: 0, matchId: rig.game.getState().matchId, species: 'PLAYER' });
    expect(stepIndex(rig)).toBe(4); // look down

    // The wrong way: the belt changes but it is not the fixed belt. The step stays and the nudge shows.
    rig.game.getState().setPlayerBelt([{ type: 'PEEK_HOP', direction: 'UP' }, { type: 'BONK_HAMMER', direction: 'UP' }]);
    expect(stepIndex(rig)).toBe(4);
    expect(rig.tutorial.getState().run).toMatchObject({ nudge: true });

    rig.game.getState().setPlayerBelt(FIXED_BELT);
    expect(stepIndex(rig)).toBe(5); // Play
    expect(rig.tutorial.getState().run).toMatchObject({ nudge: false });

    rig.game.getState().play();
    expect(stepIndex(rig)).toBe(6); // watching
    vi.advanceTimersByTime(600 * 12); // the fixed belt wins on turn 8
    expect(rig.game.getState().sim.winner).toBe('PLAYER');
    expect(stepIndex(rig)).toBe(7); // the win

    rig.controller.next();
    expect(rig.tutorial.getState().run).toEqual({ status: 'done', lessonId: 'spot-and-bonk' });
    expect(rig.tutorial.getState().progress).toEqual({ 'spot-and-bonk': 'done' });
    expect(JSON.parse(rig.storeData.data.get(TUTORIAL_STORAGE_KEY) ?? '{}')).toEqual({ version: 1, lessons: { 'spot-and-bonk': 'done' } });
    expect(vi.getTimerCount()).toBe(0);
    // Still on the lesson's board for the winner banner; the course is not closed until the player leaves.
    expect(rig.game.getState().opponentId).toBe('LESSON');
    expect(rig.tutorial.getState().snapshot?.finished).toBe(true);

    rig.screen.getState().goHome();
    expect(rig.game.getState().campaign?.levelId).toBe(C2.id); // the level is back
    expect(types(rig)).toEqual(beltOf(FIXED_BELT)); // the belt stays as the lesson left it
    expect(rig.tutorial.getState().snapshot).toBeNull();
    rig.stop();
  });
});

describe('leaving a lesson early', () => {
  it('Skip restores the belt and the level', () => {
    const rig = make();
    rig.game.getState().selectCampaignLevel(C2.match, C2.startBelt, C2.id);
    const before = types(rig);
    rig.controller.start('spot-and-bonk');
    rig.controller.skip();
    expect(rig.tutorial.getState().run).toEqual({ status: 'skipped', lessonId: 'spot-and-bonk' });
    expect(rig.tutorial.getState().progress).toEqual({ 'spot-and-bonk': 'skipped' });
    expect(rig.game.getState().campaign?.levelId).toBe(C2.id);
    expect(types(rig)).toEqual(before);
    expect(rig.tutorial.getState().snapshot).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    expect(rig.nextLevel.calls).toBe(0);
    rig.stop();
  });

  it('Skip puts a campaign level back with its own settings and the player belt (D79)', () => {
    const rig = make();
    const level = { enemyBelt: [{ type: 'PEEK_SPIN', direction: 'UP' }, { type: 'PEEK_SPIN', direction: 'UP' }], enemyHead: 44, enemyFacing: 'UP', enemyPatience: 5, playerFacing: 'RIGHT', playerHead: 29, playerPatience: 2, maxRounds: 18 } as const;
    const belt: BeltEntry[] = [{ type: 'PEEK_HOP', direction: 'DOWN' }, { type: 'BONK_HAMMER', direction: 'UP' }, { type: 'CLONE_EGG', direction: 'LEFT' }];
    rig.game.getState().selectCampaignLevel(level, belt, 'C1-3');
    rig.controller.start('spot-and-bonk');
    expect(rig.game.getState().opponentId).toBe('LESSON');
    rig.controller.skip();
    const g = rig.game.getState();
    expect(g.opponentId).toBe('CAMPAIGN');
    expect(g.campaign?.levelId).toBe('C1-3');
    expect(types(rig)).toEqual(beltOf(belt));
    expect(g.sim.maxRounds).toBe(18);
    expect(g.sim.critters['P-0']?.bodyCells[0]).toBe(29);
    expect(g.patience.ENEMY).toBe(5); // the level's own, not the lesson's
    expect(g.patience.PLAYER).toBe(8); // the player's saved choice (default 8) replaces the level's
    rig.stop();
  });

  it('Skip puts the sandbox back as the player had it', () => {
    const rig = make();
    const g = () => rig.game.getState();
    g().selectCampaignLevel(C2.match, C2.startBelt, C2.id);
    g().selectOpponent('CUSTOM');
    g().setCustomEnemyBelt([{ type: 'PEEK_SPIN', direction: 'UP' }, { type: 'BONK_HAMMER', direction: 'UP' }, { type: 'CLONE_EGG', direction: 'DOWN' }]);
    g().setFacing('ENEMY', 'DOWN');
    g().setPatience('PLAYER', 3);
    g().setEditTarget('ENEMY');
    expect(g().placeStart(60)).toBe(true);
    g().setEditTarget('PLAYER');
    const keep = { facing: g().facing, patience: g().patience, startHead: g().startHead, enemy: g().sim.species.ENEMY.belt.map((b) => b.type), editTarget: g().editTarget };

    rig.controller.start('spot-and-bonk');
    expect(g().opponentId).toBe('LESSON');
    rig.controller.skip();

    expect(g().opponentId).toBe('CUSTOM');
    expect(g().facing).toEqual(keep.facing);
    expect(g().patience).toEqual(keep.patience);
    expect(g().startHead).toEqual(keep.startHead);
    expect(g().sim.species.ENEMY.belt.map((b) => b.type)).toEqual(keep.enemy);
    expect(g().editTarget).toBe(keep.editTarget);
    rig.stop();
  });

  it('the Home button, or a confirmed Back, ends the course as skipped', () => {
    const rig = make();
    rig.game.getState().selectCampaignLevel(C2.match, C2.startBelt, C2.id);
    const before = types(rig);
    rig.controller.start('spot-and-bonk');
    rig.screen.getState().goHome();
    expect(rig.tutorial.getState().run.status).toBe('skipped');
    expect(rig.game.getState().campaign?.levelId).toBe(C2.id);
    expect(types(rig)).toEqual(before);
    expect(rig.tutorial.getState().progress).toEqual({ 'spot-and-bonk': 'skipped' });
    rig.stop();
  });

  it('a level chosen from outside ends the course and puts nothing back', () => {
    const rig = make();
    rig.controller.start('spot-and-bonk');
    rig.game.getState().selectCampaignLevel(C2.match, C2.startBelt, C2.id);
    expect(rig.tutorial.getState().run.status).toBe('skipped');
    expect(rig.game.getState().campaign?.levelId).toBe(C2.id);
    expect(rig.tutorial.getState().snapshot).toBeNull();
    rig.stop();
  });

  it('with nothing of the player\'s own on the board (a daily puzzle), Skip starts the next campaign level (D115)', () => {
    const rig = make();
    const puzzleMatch = C2.match;
    rig.game.getState().selectDailyPuzzle(puzzleMatch, C2.startBelt, 'D-001', {});
    rig.controller.start('spot-and-bonk');
    rig.controller.skip();
    expect(rig.nextLevel.calls).toBe(1);
    expect(rig.game.getState().opponentId).toBe('CAMPAIGN');
    expect(rig.game.getState().campaign?.levelId).toBe(C1.id);
    expect(rig.tutorial.getState().snapshot).toBeNull();
    rig.stop();
  });

  it('a skipped lesson never undoes a finished one', () => {
    const rig = make();
    rig.controller.start('spot-and-bonk');
    rig.tutorial.setState({ progress: { 'spot-and-bonk': 'done' } });
    rig.controller.skip();
    expect(rig.tutorial.getState().progress).toEqual({ 'spot-and-bonk': 'done' });
    rig.stop();
  });
});

describe('Reset saved data', () => {
  it('returns to the first-launch state without restoring anything', () => {
    const rig = make();
    rig.controller.start('spot-and-bonk');
    rig.controller.reset();
    expect(rig.tutorial.getState()).toMatchObject({ run: { status: 'idle' }, progress: {}, snapshot: null });
    expect(vi.getTimerCount()).toBe(0);
    // The reset of the app then puts campaign level 1 back; the tutorial must not react to that.
    rig.game.getState().selectCampaignLevel(C1.match, C1.startBelt, C1.id);
    expect(rig.tutorial.getState().run.status).toBe('idle');
    expect(rig.game.getState().campaign?.levelId).toBe(C1.id);
    rig.stop();
  });
});

describe('a stuck child (requirement 3.3)', () => {
  it('after 20 s the assist does what a tap would, step by step, with sounds after the edits', () => {
    const rig = make({ phone: true });
    rig.controller.start('spot-and-bonk');
    for (let i = 0; i < 3; i++) rig.controller.next();
    expect(stepIndex(rig)).toBe(3);

    vi.advanceTimersByTime(HINT_2_MS + 500); // select the Peek
    expect(stepIndex(rig)).toBe(4);
    expect(rig.editor.getState().selection).toMatchObject({ index: 0, species: 'PLAYER' });
    expect(rig.editor.getState().directionOpen).toBe(true); // on a phone the cross opens, like a tap

    vi.advanceTimersByTime(HINT_2_MS + 500); // point it the right way
    expect(stepIndex(rig)).toBe(5);
    expect(types(rig)).toEqual(beltOf(FIXED_BELT));
    expect(rig.sounds).toEqual(['uiTap']);

    vi.advanceTimersByTime(HINT_2_MS + 500); // press Play
    expect(rig.game.getState().playback === 'playing' || rig.game.getState().sim.turnNumber > 0).toBe(true);
    expect(stepIndex(rig)).toBeGreaterThanOrEqual(6);
    expect(rig.sounds).toEqual(['uiTap', 'playStart']);
    rig.stop();
  });

  it('on a wide screen the assist only selects the slot (the popover opens by itself)', () => {
    const rig = make({ phone: false });
    rig.controller.start('spot-and-bonk');
    for (let i = 0; i < 3; i++) rig.controller.next();
    vi.advanceTimersByTime(HINT_2_MS + 500);
    expect(rig.editor.getState().selection).toMatchObject({ index: 0 });
    expect(rig.editor.getState().directionOpen).toBe(false);
    rig.stop();
  });

  it('a hidden tab does not make the child look stuck: one tick counts at most half a second', () => {
    const rig = make();
    rig.controller.start('spot-and-bonk');
    for (let i = 0; i < 3; i++) rig.controller.next();
    // One long gap, as when a background tab wakes up after minutes: only one tick fires, worth 500 ms.
    vi.setSystemTime(Date.now() + 5 * 60_000);
    vi.advanceTimersByTime(250);
    const run = rig.tutorial.getState().run;
    expect(run.status === 'running' && run.hint).toBe(0);
    expect(stepIndex(rig)).toBe(3);
    rig.stop();
  });
});

describe('Undo in the middle of the lesson', () => {
  it('goes back to tapping the Peek when the belt is taken back while waiting for Play', () => {
    const rig = make();
    rig.controller.start('spot-and-bonk');
    for (let i = 0; i < 3; i++) rig.controller.next();
    rig.editor.getState().select({ index: 0, matchId: rig.game.getState().matchId, species: 'PLAYER' });
    rig.game.getState().setPlayerBelt(FIXED_BELT);
    expect(stepIndex(rig)).toBe(5);
    rig.game.getState().setPlayerBelt(START_BELT); // what Undo does
    expect(stepIndex(rig)).toBe(3);
    rig.stop();
  });
});
