import { describe, expect, it } from 'vitest';
import { STICKER_TYPES } from '../core';
import { categoryOf, STICKER_CATEGORY } from './stickerStyle';

describe('sticker categories', () => {
  it('covers every sticker type in the catalog', () => {
    for (const type of STICKER_TYPES) expect(categoryOf(type)).toBeDefined();
    expect(Object.keys(STICKER_CATEGORY).sort()).toEqual([...STICKER_TYPES].sort());
  });
});
