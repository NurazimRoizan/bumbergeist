import { describe, expect, it } from 'vitest';
import { entriesOf, getSticker, isDirection, makeBelt, STICKER_CATALOG, STICKER_TYPES, validateBelt } from './stickers';
import type { Sticker } from './types';

describe('sticker catalog', () => {
  it('defines all eight sticker types with matching ids', () => {
    expect(STICKER_TYPES).toHaveLength(8);
    for (const type of STICKER_TYPES) {
      const s = getSticker(type);
      expect(s.type).toBe(type);
      expect(s.id).toBe(type);
      expect(s.emoji.length).toBeGreaterThan(0);
      expect(s.name.length).toBeGreaterThan(0);
    }
    expect(Object.keys(STICKER_CATALOG)).toHaveLength(8);
  });

  it('sets offsetStep only on PEEK_HOP (2) and PEEK_FAR (5)', () => {
    expect(getSticker('PEEK_HOP').offsetStep).toBe(2);
    expect(getSticker('PEEK_FAR').offsetStep).toBe(5);
    for (const type of STICKER_TYPES) {
      if (type !== 'PEEK_HOP' && type !== 'PEEK_FAR') {
        expect(getSticker(type).offsetStep).toBeUndefined();
      }
    }
  });
});

describe('validateBelt', () => {
  it('rejects belts shorter than 2', () => {
    expect(validateBelt(makeBelt([]))).toEqual({
      ok: false,
      error: { code: 'BELT_TOO_SHORT', length: 0 },
    });
    expect(validateBelt(makeBelt(['PEEK_HOP'])).ok).toBe(false);
  });

  it('rejects belts longer than 6', () => {
    const result = validateBelt(makeBelt(Array(7).fill('PEEK_HOP')));
    expect(result).toEqual({ ok: false, error: { code: 'BELT_TOO_LONG', length: 7 } });
  });

  it.each([2, 3, 4, 5, 6])('accepts a belt of length %i', (n) => {
    const belt = makeBelt(Array(n).fill('BONK_HAMMER'));
    const result = validateBelt(belt);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toHaveLength(n);
  });
});

describe('directions on stickers', () => {
  it('marks Peek Hop/Far, Rocket Hop and Clone Egg as directional with the documented defaults', () => {
    expect(getSticker('PEEK_HOP')).toMatchObject({ directional: true, direction: 'RIGHT' });
    expect(getSticker('PEEK_FAR')).toMatchObject({ directional: true, direction: 'RIGHT' });
    expect(getSticker('BOOT_SLIDE')).toMatchObject({ directional: true, direction: 'LEFT' });
    expect(getSticker('CLONE_EGG')).toMatchObject({ directional: true, direction: 'RIGHT' });
  });

  it('keeps Spin, Bonk and Shell direction-free with the canonical UP', () => {
    for (const type of ['PEEK_SPIN', 'BONK_HAMMER', 'SHELL_HIDE'] as const) {
      expect(getSticker(type)).toMatchObject({ directional: false, direction: 'UP' });
    }
  });

  it('makeBelt uses catalog defaults for plain types', () => {
    const belt = makeBelt(['PEEK_HOP', 'BOOT_SLIDE', 'BONK_HAMMER']);
    expect(belt.map((s) => s.direction)).toEqual(['RIGHT', 'LEFT', 'UP']);
  });

  it('makeBelt applies a chosen direction to directional stickers only', () => {
    const belt = makeBelt([
      { type: 'PEEK_HOP', direction: 'DOWN' },
      { type: 'BONK_HAMMER', direction: 'LEFT' }, // ignored: Bonk has no direction
      { type: 'CLONE_EGG', direction: 'UP' },
    ]);
    expect(belt.map((s) => s.direction)).toEqual(['DOWN', 'UP', 'UP']);
    expect(belt[0]?.type).toBe('PEEK_HOP');
  });

  it('allows the same sticker twice with different directions, without touching the catalog', () => {
    const belt = makeBelt([
      { type: 'PEEK_HOP', direction: 'UP' },
      { type: 'PEEK_HOP', direction: 'DOWN' },
    ]);
    expect(belt.map((s) => s.direction)).toEqual(['UP', 'DOWN']);
    expect(getSticker('PEEK_HOP').direction).toBe('RIGHT');
  });

  it('entriesOf returns plain type/direction data and round-trips through makeBelt', () => {
    const entries = [
      { type: 'PEEK_FAR', direction: 'LEFT' },
      { type: 'SHELL_HIDE', direction: 'UP' },
      { type: 'BOOT_SLIDE', direction: 'DOWN' },
    ] as const;
    const belt = makeBelt(entries);
    expect(entriesOf(belt)).toEqual(entries);
    expect(entriesOf(makeBelt(entriesOf(belt)))).toEqual(entries);
  });

  it('validateBelt rejects an invalid direction with its index', () => {
    const good = makeBelt(['PEEK_HOP', 'BONK_HAMMER']);
    expect(validateBelt(good).ok).toBe(true);
    const bad: Sticker[] = [...good, { ...getSticker('PEEK_FAR'), direction: 'SIDEWAYS' as Sticker['direction'] }];
    const result = validateBelt(bad);
    expect(result).toEqual({ ok: false, error: { code: 'BELT_BAD_DIRECTION', index: 2 } });
  });

  it('isDirection accepts only the four directions', () => {
    for (const d of ['UP', 'RIGHT', 'DOWN', 'LEFT']) expect(isDirection(d)).toBe(true);
    for (const d of ['up', 'NORTH', '', 'LEFT ']) expect(isDirection(d)).toBe(false);
  });
});