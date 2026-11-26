import { describe, expect, it } from 'vitest';
import type { StickerType } from '../../core';
import { DEFAULT_FACING, DEFAULT_MAX_ROUNDS, DEFAULT_PATIENCE, OPPONENT_PRESETS, entriesOf, makeBelt } from '../../core';
import type { LessonMatch } from '../../store/lessonMatch';
import { levelById } from '../levels';
import { beltsForOrder, orderings, winsByOrder, winsForOrder } from './reorder';

/** A core preset as a match: the umpire's start cells, both facing left, default patience and rounds (test data). */
const presetMatch = (level: number): LessonMatch => {
  const preset = OPPONENT_PRESETS.find((p) => p.level === level)!;
  return {
    enemyBelt: entriesOf(makeBelt(preset.belt)),
    enemyHead: null,
    enemyFacing: DEFAULT_FACING.ENEMY,
    enemyPatience: DEFAULT_PATIENCE.ENEMY,
    playerFacing: DEFAULT_FACING.PLAYER,
    playerHead: null,
    playerPatience: DEFAULT_PATIENCE.PLAYER,
    maxRounds: DEFAULT_MAX_ROUNDS,
  };
};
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
  it('counts exactly (a fixed case: Sleepyhead, from the lab: Peek, Bonk, Egg wins 13 of 16 directions, with a repeated peek sweeping along its line)', () => {
    const match = presetMatch(1);
    const first = winsByOrder(match, DEFAULT_ORDER)[0]!;
    expect(first.total).toBe(16);
    expect(first.wins).toBe(13);
    expect(winsForOrder(match, DEFAULT_ORDER)).toEqual(first);
  });

  it('finds a match where the default order always loses but another order wins (the shape of a "re-order" level, D82)', () => {
    // The campaign's re-order level is exactly this shape (its own test proves it too); this keeps the lab function honest.
    const { match } = levelById('C2-3')!;
    const [asDefault, ...others] = winsByOrder(match, DEFAULT_ORDER);
    expect(asDefault?.wins).toBe(0);
    expect(others.some((o) => o.wins > 0)).toBe(true);
  });
});
