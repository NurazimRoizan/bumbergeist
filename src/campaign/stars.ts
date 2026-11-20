import type { BeltEntry, SpeciesId } from '../core';
import type { CampaignLevel } from './types';

/**
 * The star rubric (campaign requirement 5.3, decision D90), one pure function.
 *
 * - 0 stars: no win (a loss or a draw).
 * - 1 star: a win on tiles at the round limit.
 * - 2 stars: a knockout; or a win on tiles in a level whose own solution wins on tiles (so a level is never capped
 *   below what its intended answer earns).
 * - 3 stars: the level's star goal when it has one (win with that sticker on the belt by that round); otherwise a
 *   knockout within the level's par rounds.
 */

export type Stars = 0 | 1 | 2 | 3;

/** How a finished match went, as the rubric needs it. */
export interface MatchOutcome {
  readonly winner: SpeciesId | 'DRAW' | null;
  readonly reason: 'KNOCKOUT' | 'TIME_LIMIT' | null;
  /** The round the match ended in. */
  readonly rounds: number;
  /** The player's belt for that match. */
  readonly belt: readonly BeltEntry[];
}

/** The level fields the rubric reads (`par.reason` is how the level's own solution wins). */
export type StarLevel = Pick<CampaignLevel, 'par' | 'starGoal'>;

/** True when the outcome meets the level's 3-star condition (with or without a star goal). */
export function meetsStarGoal(level: StarLevel, outcome: MatchOutcome): boolean {
  if (outcome.winner !== 'PLAYER') return false;
  const goal = level.starGoal;
  if (goal !== undefined) {
    return outcome.rounds <= goal.withinRounds && outcome.belt.some((entry) => entry.type === goal.sticker);
  }
  return outcome.reason === 'KNOCKOUT' && outcome.rounds <= level.par.rounds;
}

export function starsFor(level: StarLevel, outcome: MatchOutcome): Stars {
  if (outcome.winner !== 'PLAYER') return 0;
  if (meetsStarGoal(level, outcome)) return 3;
  if (outcome.reason === 'KNOCKOUT') return 2;
  return level.par.reason === 'TIME_LIMIT' ? 2 : 1;
}

/** The higher of two star counts: a replay never lowers a level's stars (requirement 5.1). */
export const bestStars = (a: Stars, b: Stars): Stars => (a >= b ? a : b);
