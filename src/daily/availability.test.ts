import { describe, expect, it } from 'vitest';
import { STICKER_TYPES } from '../core';
import { dailyAvailability } from './availability';

describe('dailyAvailability', () => {
  it('everything is usable when the puzzle sets no toolbox', () => {
    expect(STICKER_TYPES.every((t) => dailyAvailability({})[t] === 'usable')).toBe(true);
  });

  it('allowed stickers are usable and the rest locked, never undiscovered', () => {
    const map = dailyAvailability({ allowed: ['PEEK_HOP', 'BONK_HAMMER'] });
    expect(map.PEEK_HOP).toBe('usable');
    expect(map.BONK_HAMMER).toBe('usable');
    const others = STICKER_TYPES.filter((t) => t !== 'PEEK_HOP' && t !== 'BONK_HAMMER');
    expect(others.every((t) => map[t] === 'locked')).toBe(true);
  });
});