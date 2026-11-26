import { entriesOf, getSticker } from '../core';
import type { CueName } from '../audio';
import { toBeltKey } from '../store/beltModel';
import type { createEditorStore } from '../store/editorStore';
import type { createScreenStore } from '../store/screenStore';
import type { createGameStore } from '../store/useGameStore';
import { findPlan, nextLessonId, stepsFor } from './lessonScripts';
import { signalsFrom, snapshotFrom } from './signals';
import type { LessonPlan } from './tutorialBelts';
import type { Assist } from './tutorialScript';
import { isWaitingToAppear, tutorialReducer } from './tutorialReducer';
import type { RunningState, TutorialEvent, TutorialState } from './tutorialReducer';
import type { PreTutorial, TutorialStore } from './tutorialStore';
import { withLessonStatus } from './tutorialStorage';
import type { LessonStatus, TutorialStorage } from './tutorialStorage';

/** How often the stuck timer ticks while a lesson runs, and the most one tick may count (a throttled background tab). */
export const TICK_INTERVAL_MS = 250;
const MAX_TICK_MS = 500;

export interface Timers {
  set(callback: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export interface TutorialControllerDeps {
  readonly tutorial: TutorialStore;
  readonly game: Pick<ReturnType<typeof createGameStore>, 'getState' | 'subscribe'>;
  readonly editor: Pick<ReturnType<typeof createEditorStore>, 'getState' | 'subscribe'>;
  readonly screen: Pick<ReturnType<typeof createScreenStore>, 'getState' | 'subscribe'>;
  /** Starts the next campaign level when a lesson ends with nothing of the player's own to put back (D115). */
  readonly campaign: { startNext(): boolean };
  readonly storage: TutorialStorage;
  /** True on the phone layout, where tapping a directional slot opens the direction cross (D38, D41). */
  isPhone(): boolean;
  /** Sounds are played AFTER the edit that triggers them: an edit restarts the match and cancels pending sounds. */
  playSound(cue: CueName): void;
  readonly timers: Timers;
  now(): number;
}

export interface TutorialController {
  /** Starts a lesson (replacing whatever match is on the board). False when the lesson has no script yet. */
  start(lessonId: string): boolean;
  skip(): void;
  /** On the last step of a lesson: ends it as done and starts the next lesson (D64). False when there is none. */
  nextLesson(): boolean;
  next(): void;
  /** Back to the first-launch state without restoring anything (Reset saved data). */
  reset(): void;
  /** Subscribes to the stores; returns the function that stops it. Call once at startup. */
  attach(): () => void;
  /** Reads the stores now and tells the state machine (also done on every store change). */
  sync(): void;
}

/**
 * The thin layer around the pure state machine (design sections 5 and 13.3): it starts a lesson on the game store,
 * turns store changes into `signals` events, ticks the stuck timer while a lesson runs, runs the assist when a step
 * has been stuck for 20 s, and puts the player's belt, opponent and sandbox settings back on a skip. It never runs in
 * the render loop. The stores and the timers are injected, so it is tested with real stores and fake timers.
 */
export function createTutorialController(deps: TutorialControllerDeps): TutorialController {
  const { tutorial, game, editor, screen, storage, timers, campaign } = deps;

  let tickHandle: unknown = null;
  let lastTick = 0;
  /** True while this controller changes the opponent itself, so its own changes are not mistaken for the player's. */
  let restoring = false;

  const run = (): TutorialState => tutorial.getState().run;
  const planOf = (state: TutorialState): LessonPlan | undefined => (state.status === 'idle' ? undefined : findPlan(state.lessonId));

  // ----- the pre-tutorial snapshot -------------------------------------------------------------------------

  const capture = (): PreTutorial => {
    const g = game.getState();
    return {
      opponent: g.opponentId === 'CUSTOM' ? 'CUSTOM' : null,
      campaign: g.opponentId === 'CAMPAIGN' ? g.campaign : null,
      playerBelt: entriesOf(g.sim.species.PLAYER.belt),
      customEnemyBelt: g.customEnemyBelt,
      facing: g.facing,
      startHead: g.startHead,
      patience: g.patience,
      editTarget: g.editTarget,
      finished: false,
    };
  };

  /** Puts the opponent back, and the player's belt too unless the lesson was won (then the belt stays, requirement 8.2). */
  const restore = (snapshot: PreTutorial, keepBelt: boolean): void => {
    restoring = true;
    try {
      if (snapshot.campaign !== null) {
        // A campaign level was on the board: put it back with the right belt (D79).
        const belt = keepBelt ? entriesOf(game.getState().sim.species.PLAYER.belt) : snapshot.playerBelt;
        game.getState().selectCampaignLevel(snapshot.campaign.match, belt, snapshot.campaign.levelId);
        return;
      }
      if (snapshot.opponent === null) {
        // Nothing of the player's own to put back: the next campaign level, what Play continues with (D115).
        campaign.startNext();
        return;
      }
      game.getState().selectOpponent(snapshot.opponent);
      if (!keepBelt) game.getState().setPlayerBelt(snapshot.playerBelt);
      if (snapshot.opponent === 'CUSTOM') {
        const g = () => game.getState();
        for (const species of ['PLAYER', 'ENEMY'] as const) {
          if (snapshot.facing[species] !== g().facing[species]) g().setFacing(species, snapshot.facing[species]);
          // No patience here: the sandbox default is fixed now (own tries live on the stickers, which the belt restore keeps).
        }
        for (const species of ['PLAYER', 'ENEMY'] as const) {
          const head = snapshot.startHead[species];
          if (head === null) continue;
          g().setEditTarget(species);
          g().placeStart(head);
        }
        g().setEditTarget(snapshot.editTarget);
      }
    } finally {
      restoring = false;
    }
  };

  // ----- ending a lesson -----------------------------------------------------------------------------------

  const saveStatus = (lessonId: string, status: LessonStatus): void => {
    const plan = findPlan(lessonId);
    if (plan === undefined) return;
    const progress = withLessonStatus(tutorial.getState().progress, plan.id, status);
    tutorial.setState({ progress });
    storage.save(progress);
  };

  const onFinished = (lessonId: string): void => {
    saveStatus(lessonId, 'done');
    const { snapshot } = tutorial.getState();
    if (snapshot !== null) tutorial.setState({ snapshot: { ...snapshot, finished: true } });
  };

  const onSkipped = (lessonId: string): void => {
    saveStatus(lessonId, 'skipped');
    const { snapshot } = tutorial.getState();
    tutorial.setState({ snapshot: null });
    if (snapshot !== null && game.getState().opponentId === 'LESSON') restore(snapshot, false);
  };

  /** After a win, going home (or choosing a level) ends the course: the opponent goes back, the belt stays. */
  const closeFinishedCourse = (putOpponentBack: boolean): void => {
    const { snapshot } = tutorial.getState();
    if (snapshot === null || run().status === 'running') return;
    tutorial.setState({ snapshot: null });
    if (putOpponentBack && game.getState().opponentId === 'LESSON') restore(snapshot, true);
  };

  // ----- the stuck timer and the assist --------------------------------------------------------------------

  const stopTimer = (): void => {
    if (tickHandle === null) return;
    timers.clear(tickHandle);
    tickHandle = null;
  };

  const startTimer = (): void => {
    if (tickHandle !== null) return;
    lastTick = deps.now();
    tickHandle = timers.set(() => {
      const now = deps.now();
      const dtMs = Math.min(now - lastTick, MAX_TICK_MS);
      lastTick = now;
      dispatch({ type: 'tick', dtMs });
    }, TICK_INTERVAL_MS);
  };

  const runAssist = (assist: Assist, plan: LessonPlan): void => {
    const g = game.getState();
    switch (assist.kind) {
      case 'selectSlot': {
        const entry = g.sim.species.PLAYER.belt[assist.slot - 1];
        if (entry === undefined) return;
        // The same call a tap makes: on a phone a directional sticker also opens its direction cross.
        const opensCross = deps.isPhone() && getSticker(entry.type).directional;
        editor.getState().select({ index: assist.slot - 1, matchId: g.matchId, species: 'PLAYER' }, { wobble: true, direction: opensCross });
        return;
      }
      case 'openPicker':
        // The same as a tap on the plus (phones; on wider screens the cards are always shown, so this step passes by itself).
        editor.getState().openPicker();
        return;
      case 'fixBelt':
        g.setPlayerBelt(plan.fixedBelt);
        deps.playSound('uiTap'); // after the edit
        return;
      case 'play':
        g.play();
        deps.playSound('playStart');
        return;
    }
  };

  const assistIfStuck = (before: TutorialState, after: RunningState): void => {
    if (after.hint !== 2 || (before.status === 'running' && before.hint === 2 && before.step === after.step)) return;
    const step = stepsFor(after.lessonId)[after.step];
    const plan = findPlan(after.lessonId);
    if (step?.assist === undefined || plan === undefined) return;
    runAssist(step.assist, plan);
    dispatch({ type: 'assisted' });
  };

  /**
   * A watch step starts: the selected slot is let go, so its options (the popover on wide screens, which the game only
   * closes by itself on phones) do not cover the board the child is asked to watch.
   */
  const clearWhenWatching = (before: TutorialState, after: RunningState): void => {
    if (stepsFor(after.lessonId)[after.step]?.waitFor !== 'matchFinished') return;
    if (before.status === 'running' && before.step === after.step) return;
    if (editor.getState().selection !== null) editor.getState().clearSelection();
  };

  /** A step that waits out of sight (the whiff, the bonk) pauses the match when it appears, so the child can read it. */
  const pauseWhenAppearing = (before: TutorialState, after: RunningState): void => {
    const steps = stepsFor(after.lessonId);
    if (steps[after.step]?.appearOn === undefined || isWaitingToAppear(after, steps)) return;
    const wasHidden = before.status === 'running' && before.step === after.step && isWaitingToAppear(before, steps);
    const newStep = before.status !== 'running' || before.step !== after.step;
    if (wasHidden || newStep) game.getState().pause();
  };

  // ----- the state machine -----------------------------------------------------------------------------------

  function dispatch(event: TutorialEvent): void {
    const before = run();
    const lessonId = event.type === 'start' ? event.lessonId : before.status === 'idle' ? '' : before.lessonId;
    const after = tutorialReducer(before, event, stepsFor(lessonId));
    if (after === before) return;
    tutorial.setState({ run: after });

    if (after.status === 'running') {
      startTimer();
      clearWhenWatching(before, after);
      pauseWhenAppearing(before, after);
      assistIfStuck(before, after);
    } else {
      stopTimer();
    }
    if (before.status === 'running' && after.status === 'done') onFinished(after.lessonId);
    if (before.status === 'running' && after.status === 'skipped') onSkipped(after.lessonId);
  }

  const sync = (): void => {
    const state = run();
    const plan = planOf(state);
    if (state.status !== 'running' || plan === undefined) return;
    const snapshot = snapshotFrom(game.getState(), editor.getState(), !deps.isPhone());
    const fixedKey = toBeltKey(plan.fixedBelt);
    const waitsForBelt = stepsFor(state.lessonId)[state.step]?.waitFor === 'beltFixed';
    // A wrong turn: the child changed the belt but not to the fixed one (a wrong direction, or another sticker).
    const wrong = waitsForBelt && snapshot.playerBeltKey !== fixedKey && snapshot.playerBeltKey !== toBeltKey(plan.startBelt);
    dispatch({ type: 'signals', signals: signalsFrom(snapshot, fixedKey), wrong });
  };

  const clearEditor = (): void => {
    const e = editor.getState();
    e.clearSelection();
    e.closePicker();
    e.clearUndo();
    e.setCaption(null);
    e.clearNotice();
  };

  const startLesson = (lessonId: string): boolean => {
    const plan = findPlan(lessonId);
    if (plan === undefined || stepsFor(lessonId).length === 0) return false;
    const { snapshot } = tutorial.getState();
    // A course already under way keeps what the player had at its start; a new lesson is not finished yet.
    tutorial.setState({ snapshot: snapshot === null ? capture() : { ...snapshot, finished: false } });
    clearEditor();
    game.getState().selectLesson(plan.match, plan.startBelt, plan.name);
    screen.getState().goGame();
    dispatch({ type: 'start', lessonId });
    sync(); // anything already true counts
    return true;
  };

  return {
    start: startLesson,

    skip() {
      dispatch({ type: 'skip' });
    },

    next() {
      dispatch({ type: 'next' });
      sync(); // a step reached by Next may already be satisfied (the cards are always shown on a wide screen)
    },

    nextLesson() {
      const state = run();
      if (state.status !== 'running') return false;
      const steps = stepsFor(state.lessonId);
      const following = nextLessonId(state.lessonId);
      if (following === null || state.step !== steps.length - 1) return false;
      dispatch({ type: 'next' }); // the lesson is done and saved
      return startLesson(following);
    },

    reset() {
      stopTimer();
      tutorial.setState({ run: { status: 'idle' }, progress: {}, snapshot: null });
    },

    sync,

    attach() {
      const stopGame = game.subscribe((state, previous) => {
        if (!restoring && previous.opponentId === 'LESSON' && state.opponentId !== 'LESSON') {
          // Someone else left the lesson (the Levels sheet, a reset): the course is over and nothing is put back.
          if (run().status === 'running') dispatch({ type: 'skip' });
          tutorial.setState({ snapshot: null });
          return;
        }
        sync();
      });
      const stopEditor = editor.subscribe(sync);
      const stopScreen = screen.subscribe((state, previous) => {
        if (state.screen !== 'home' || previous.screen === 'home') return;
        // Leaving the game screen ends the course: skipped in the middle of a lesson (requirement 1.6), or the
        // opponent goes back after a win.
        if (run().status === 'running') dispatch({ type: 'skip' });
        else closeFinishedCourse(true);
      });
      return () => {
        stopGame();
        stopEditor();
        stopScreen();
        stopTimer();
      };
    },
  };
}
