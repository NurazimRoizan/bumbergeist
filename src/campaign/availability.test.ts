import { describe, expect, it } from 'vitest';
import { STICKER_TYPES } from '../core';
import { LOCKED_MESSAGE, stickerAvailability } from './availability';
import { LEVELS, levelById } from './levels';
import { EMPTY_PROGRESS, recordResult } from './progress';

const wonAll = LEVELS.reduce(
  (p, level) => recordResult(p, level, { winner: 'PLAYER', reason: 'KNOCKOUT', rounds: 1, belt: level.solution }),
  EMPTY_PROGRESS,
);

describe('stickerAvailability (D91, D92)', () => {
  it('makes every sticker usable outside a campaign level (sandbox, presets, lessons)', () => {
    const map = stickerAvailability(EMPTY_PROGRESS, null);
    expect(STICKER_TYPES.every((t) => map[t] === 'usable')).toBe(true);
  });

  it('in level 1 the three starters are usable and the other five are undiscovered', () => {
    const map = stickerAvailability(EMPTY_PROGRESS, LEVELS[0]!);
    expect(STICKER_TYPES.filter((t) => map[t] === 'usable').sort()).toEqual(['BONK_HAMMER', 'CLONE_EGG', 'PEEK_HOP']);
    expect(STICKER_TYPES.filter((t) => map[t] === 'undiscovered')).toHaveLength(5);
    expect(STICKER_TYPES.some((t) => map[t] === 'locked')).toBe(false);
  });

  it('in a chapter 5 level, discovered stickers that are not allowed are locked, not undiscovered', () => {
    const level = levelById('C5-1')!;
    const map = stickerAvailability(wonAll, level);
    for (const t of STICKER_TYPES) expect(map[t]).toBe(level.allowed.includes(t) ? 'usable' : 'locked');
  });

  it('has a short message for each state that cannot be used', () => {
    expect(LOCKED_MESSAGE.locked.length).toBeLessThanOrEqual(40);
    expect(LOCKED_MESSAGE.undiscovered.length).toBeLessThanOrEqual(40);
  });
});
