import type { ActiveOpponentId } from '../store/useGameStore';
import { LEVELS } from './levels';
import { currentLevelId } from './progress';
import type { Progress } from './progress';
import type { CampaignLevel } from './types';

/**
 * What the home screen's Play does once the tutorial has had its turn (decision D96): continue the campaign. A
 * campaign level already on the board is resumed as it is (its match, belt and banner survive the trip home);
 * anything else (nothing played yet, a lesson, the sandbox) starts the next level to beat. Pure.
 */
export type PlayTarget = { readonly kind: 'resume' } | { readonly kind: 'start'; readonly levelId: string };

export interface BoardLike {
  readonly opponentId: ActiveOpponentId;
  readonly campaign: { readonly levelId: string } | null;
}

export function playTarget(board: BoardLike, progress: Progress, levels: readonly CampaignLevel[] = LEVELS): PlayTarget {
  if (board.opponentId === 'CAMPAIGN' && board.campaign !== null) return { kind: 'resume' };
  return { kind: 'start', levelId: currentLevelId(progress, levels) ?? levels[0]?.id ?? '' };
}
