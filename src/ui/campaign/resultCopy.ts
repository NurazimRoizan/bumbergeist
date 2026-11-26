import { levelById } from '../../campaign/levels';
import { SPEED_UNLOCKS } from '../../campaign/progress';
import type { CampaignLevel } from '../../campaign/types';
import { stickerName } from '../stickerCopy';

/** The line that tells how to earn 3 stars on a level (D90). */
export function starGoalText(level: Pick<CampaignLevel, 'par' | 'starGoal'>): string {
  const goal = level.starGoal;
  if (goal !== undefined) return `3 stars: use ${stickerName(goal.sticker)} and win by round ${goal.withinRounds}.`;
  return `3 stars: knock them out by round ${level.par.rounds}.`;
}

/** The level that unlocks a faster speed, as "level 6" (its number on the map). */
const unlockLevel = (speed: 2 | 4): { number: number; name: string } => {
  const level = levelById(SPEED_UNLOCKS[speed]);
  return { number: level?.number ?? 0, name: level?.name ?? '' };
};

/** What the speed button says when the next speed is locked: the level to win, short enough for the button. */
export function speedLockText(next: 2 | 4): { label: string; ariaLabel: string } {
  const { number, name } = unlockLevel(next);
  return {
    label: `Win level ${number}`,
    ariaLabel: `Speed ${next} times is locked. Win level ${number}, ${name}, to unlock it`,
  };
}

/** The line on the result screen when a win allows a faster speed for the first time. */
export const speedUnlockedText = (speed: 2 | 4): string => `Faster play! ${speed}x speed is unlocked.`;
