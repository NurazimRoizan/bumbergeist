import { STICKER_TYPES } from '../core';
import type { StickerType } from '../core';
import { LEVELS } from './levels';
import { unlockedStickers, usableStickers } from './progress';
import type { Progress } from './progress';
import type { CampaignLevel } from './types';

/**
 * How a sticker card shows in the toybox (decisions D91 and D92):
 * - `usable`: a normal card;
 * - `locked`: discovered (unlocked) but not allowed in this level: locked and dimmed, its name shown;
 * - `undiscovered`: not unlocked yet: locked and shown as a silhouette, its name hidden.
 * Outside a campaign level (presets, the sandbox, the lessons) every sticker is usable.
 */
export type StickerAvailability = 'usable' | 'locked' | 'undiscovered';

export type AvailabilityMap = Readonly<Record<StickerType, StickerAvailability>>;

const ALL_USABLE = Object.fromEntries(STICKER_TYPES.map((t) => [t, 'usable'])) as AvailabilityMap;

export function stickerAvailability(progress: Progress, level: CampaignLevel | null, levels: readonly CampaignLevel[] = LEVELS): AvailabilityMap {
  if (level === null) return ALL_USABLE;
  const discovered = unlockedStickers(progress, levels);
  const usable = new Set(usableStickers(progress, level, levels));
  return Object.fromEntries(
    STICKER_TYPES.map((t) => [t, usable.has(t) ? 'usable' : discovered.has(t) ? 'locked' : 'undiscovered']),
  ) as AvailabilityMap;
}

/** What a tap on a card that cannot be used says (short, for the notice line). */
export const LOCKED_MESSAGE: Readonly<Record<Exclude<StickerAvailability, 'usable'>, string>> = {
  locked: 'Not in this level. Try the others!',
  undiscovered: 'Win more levels to find this one!',
};
