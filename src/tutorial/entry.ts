import { getAudio } from '../audio';
import { useCampaignStore } from '../campaign/campaignRuntime';
import { playTarget } from '../campaign/playTarget';
import { useScreenStore } from '../store/screenStore';
import { useGameStore } from '../store/useGameStore';
import { parseTutorialSwitch, shouldStartTutorialOnPlay } from './firstPlay';
import type { TutorialSwitch } from './firstPlay';
import { useLessonsSheetStore } from './lessonsSheetStore';
import { LESSON_PLANS } from './tutorialBelts';
import { tutorialController } from './tutorialRuntime';
import { useTutorialStore } from './tutorialStore';
import { hasSeenTutorial } from './tutorialStorage';
import type { TutorialProgress } from './tutorialStorage';

/**
 * The tutorial's doors (tutorial tasks 5.1 and 5.4). The home screen's Play and How to play buttons come through
 * here, and so will the campaign spec (requirement 8.5): it may call `startTutorial()` and read `tutorialProgress()`
 * and `hasSeenTutorial()`, and nothing else.
 */

const FIRST_LESSON = LESSON_PLANS[0]?.id ?? 'spot-and-bonk';

/** `?tutorial=on` forces lesson 1 only on the first Play of a page load, not on every trip back from home (D68). */
let forcedPlayUsed = false;

const urlSwitch = (): TutorialSwitch => (typeof location === 'undefined' ? null : parseTutorialSwitch(location.search));

/**
 * Starts a lesson (lesson 1 by default) on the game screen, replacing the match on the board. False when the lesson
 * cannot start (it has no script yet). The start sound plays after the edit: an edit restarts the match and cancels
 * pending sounds.
 */
export function startTutorial(lessonId: string = FIRST_LESSON): boolean {
  const started = tutorialController.start(lessonId);
  if (started) getAudio().play('playStart');
  return started;
}

/** What the home screen's Play does: lesson 1 the first time (D68), otherwise the campaign (D96). */
export function playFromHome(): void {
  const forced = urlSwitch();
  const effective: TutorialSwitch = forced === 'on' && forcedPlayUsed ? null : forced;
  if (forced === 'on') forcedPlayUsed = true;
  if (shouldStartTutorialOnPlay(useTutorialStore.getState().progress, effective) && startTutorial()) return;
  // Otherwise Play continues the campaign (D96): the campaign level on the board, or the next level to beat.
  const target = playTarget(useGameStore.getState(), useCampaignStore.getState().progress);
  if (target.kind === 'start') useCampaignStore.getState().startLevel(target.levelId);
  getAudio().play('playStart'); // after the edit, which cancels pending sounds
  useScreenStore.getState().goGame();
}

/** The home screen's How to play: the list of lessons, each startable at any time (D64, requirement 1.2). */
export function howToPlay(): void {
  useLessonsSheetStore.getState().openSheet();
}

/** Which lessons were finished or skipped (for the campaign spec). */
export const tutorialProgress = (): TutorialProgress => useTutorialStore.getState().progress;

export { hasSeenTutorial };
