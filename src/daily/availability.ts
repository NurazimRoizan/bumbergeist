import { STICKER_TYPES } from '../core';
import type { AvailabilityMap } from '../campaign/availability';
import { resolveRules } from './puzzle';
import type { DailyRules } from './puzzle';

/**
 * How the toybox shows while a daily puzzle is on the board (D101): the puzzle's allowed stickers are usable, every other
 * sticker is `locked` (dimmed with its name, never a silhouette: a daily puzzle is not tied to campaign progress).
 */
export function dailyAvailability(rules: DailyRules): AvailabilityMap {
  const { allowed } = resolveRules(rules);
  return Object.fromEntries(STICKER_TYPES.map((t) => [t, allowed.includes(t) ? 'usable' : 'locked'])) as AvailabilityMap;
}