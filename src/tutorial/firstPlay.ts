import { hasSeenTutorial } from './tutorialStorage';
import type { TutorialProgress } from './tutorialStorage';

/**
 * What the first Play from the home screen does about the tutorial (decision D68). It is one small pure function on
 * purpose: the owner wants the daily challenge to become the default first-Play target later, and the daily-puzzle
 * spec changes this function and nothing else.
 */

/** The URL switch: `on` forces the tutorial, `off` forbids it, null leaves it to the saved progress. */
export type TutorialSwitch = 'on' | 'off' | null;

const ON = ['on', '1', 'true', 'yes'];
const OFF = ['off', '0', 'false', 'no'];

/** Reads `?tutorial=...` from a location search string (`window.location.search`). Unknown values mean no switch. */
export function parseTutorialSwitch(search: string): TutorialSwitch {
  let value: string | null;
  try {
    value = new URLSearchParams(search).get('tutorial');
  } catch {
    return null;
  }
  if (value === null) return null;
  const lower = value.trim().toLowerCase();
  if (ON.includes(lower)) return 'on';
  if (OFF.includes(lower)) return 'off';
  return null;
}

/** True when pressing Play on the home screen should start lesson 1 instead of going straight to the board. */
export const shouldStartTutorialOnPlay = (progress: TutorialProgress, urlSwitch: TutorialSwitch): boolean => {
  if (urlSwitch === 'off') return false;
  if (urlSwitch === 'on') return true;
  return !hasSeenTutorial(progress);
};
