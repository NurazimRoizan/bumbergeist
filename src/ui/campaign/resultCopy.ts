import type { CampaignLevel } from '../../campaign/types';
import { stickerName } from '../stickerCopy';

/** The line that tells how to earn 3 stars on a level (D90). */
export function starGoalText(level: Pick<CampaignLevel, 'par' | 'starGoal'>): string {
  const goal = level.starGoal;
  if (goal !== undefined) return `3 stars: use ${stickerName(goal.sticker)} and win by round ${goal.withinRounds}.`;
  return `3 stars: knock them out by round ${level.par.rounds}.`;
}