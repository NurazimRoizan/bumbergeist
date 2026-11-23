import type { StickerType } from '../../core';
import type { StarLevel } from '../../campaign/stars';
import { starGoalText } from './resultCopy';

/**
 * The "how to win" lines on a level card and the Daily card (owner request after the daily-puzzle spec). Only Mega Bonk
 * can knock a Critter out (`src/core/rules/bonk.ts`), so without it the only way to win is to hold more tiles when the
 * round limit is reached; the player is told so before the match instead of finding out by waiting. Pure.
 */
export interface HowToWinInput {
  /** The stickers the player can put on the belt here. */
  readonly usable: readonly StickerType[];
  readonly maxRounds: number;
  /** The plural enemy name in the current theme, e.g. "Pumpkins". */
  readonly enemyName: string;
}

/** True when no knockout is possible: Mega Bonk is not usable. */
export const tilesOnly = (usable: readonly StickerType[]): boolean => !usable.includes('BONK_HAMMER');

/** The no-bonk line, or null when Mega Bonk is usable. */
export function noBonkLine({ usable, maxRounds, enemyName }: HowToWinInput): string | null {
  if (!tilesOnly(usable)) return null;
  const help = usable.includes('CLONE_EGG') ? ' Clone Eggs help!' : '';
  return `No bonking here! Win on tiles: have more than the ${enemyName} at round ${maxRounds}.${help}`;
}

/** The 3-star line, the same words as the winner banner (D90). */
export const threeStarLine = (level: StarLevel): string => starGoalText(level);
