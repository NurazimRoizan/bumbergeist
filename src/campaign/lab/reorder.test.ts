import { describe, expect, it } from 'vitest';
import type { StickerType } from '../../core';
import { presetByLevel, presetMatch } from '../presetMatch';
import { beltsForOrder, orderings, winsByOrder, winsForOrder } from './reorder';

const DEFAULT_ORDER: StickerType[] = ['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'];

describe('orderings and beltsForOrder', () => {
  it('lists every order of three stickers, the given one first', () => {
    const all = orderings(DEFAULT_ORDER);
    expect(all).toHaveLength(6);
    expect(all[0]).toEqual(DEFAULT_ORDER);
    expect(new Set(all.map((o) => o.join())).size).toBe(6);
  });

  it('gives each directional sticker four directions and the others one', () => {
    expect(beltsForOrder(DEFAULT_ORDER)).toHaveLength(16);
    expect(beltsForOrder(['BONK_HAMMER'])).toHaveLength(1);
    expect(beltsForOrder(['PEEK_HOP', 'PEEK_FAR'])).toHaveLength(16);
  });
});

describe('winsByOrder', () => {
  it('counts exactly (a fixed case: Sleepyhead, from the lab: Peek, Bonk, Egg wins 13 of 16 directions)', () => {
    const match = presetMatch(presetByLevel(1)!);
    const first = winsByOrder(match, DEFAULT_ORDER)[0]!;
    expect(first.total).toBe(16);
    expect(first.wins).toBe(13);
    expect(winsForOrder(match, DEFAULT_ORDER)).toEqual(first);
  });

  it('finds a match where the default order always loses but another order wins (the shape of a "re-order" level, D82)', () => {
    // Sneaky Snoop moved to cell 3, facing up, with the child facing left: Peek-first belts never win, egg-first ones do.
    const match = { ...presetMatch(presetByLevel(4)!), enemyHead: 3, enemyFacing: 'UP' as const };
    const [asDefault, ...others] = winsByOrder(match, DEFAULT_ORDER);
    expect(asDefault?.wins).toBe(0);
    expect(others.map((o) => o.wins)).toEqual([0, 0, 15, 15, 9]);
  });
});
