import { describe, expect, it } from 'vitest';
import type { BeltEntry, StickerType } from '../../core';
import { runLesson } from '../../tutorial/lessonMatch';
import { LESSON_PLANS } from '../../tutorial/tutorialBelts';
import { beltOptions, playBelt, searchWins, spaceSizeOf } from './search';
import type { SearchTarget } from './search';
import { summarize } from './summary';

const plan = LESSON_PLANS[0]!;
const PEEK_BONK: readonly StickerType[] = ['PEEK_HOP', 'BONK_HAMMER'];
/** Lesson 1's opponent with only Peek and Bonk: 5 options, 25 belts of length 2. */
const TINY: SearchTarget = { match: plan.match, allowed: PEEK_BONK };

const key = (belt: readonly BeltEntry[]): string => belt.map((e) => `${e.type}:${e.direction}`).join(',');

describe('beltOptions', () => {
  it('gives a directional sticker four options and any other one', () => {
    expect(beltOptions(['PEEK_HOP'])).toHaveLength(4);
    expect(beltOptions(['BONK_HAMMER'])).toHaveLength(1);
    expect(beltOptions(PEEK_BONK)).toHaveLength(5);
    expect(beltOptions(['PEEK_HOP', 'PEEK_HOP'])).toHaveLength(4);
  });

  it('gives all 8 stickers 20 options at most, as the design says', () => {
    const all = ['PEEK_HOP', 'PEEK_FAR', 'PEEK_SPIN', 'BONK_HAMMER', 'CLONE_EGG', 'SHELL_HIDE', 'BOOT_SLIDE', 'BOOT_CHASE'] as const;
    expect(beltOptions(all).length).toBeLessThanOrEqual(20);
  });
});

describe('spaceSizeOf', () => {
  it('adds up the belts of every length', () => {
    expect(spaceSizeOf(5, 2, 2)).toBe(25);
    expect(spaceSizeOf(5, 2, 3)).toBe(150);
    expect(spaceSizeOf(0, 2, 4)).toBe(0);
  });
});

describe('searchWins on a tiny case', () => {
  const result = searchWins(TINY, { minLength: 2, maxLength: 2 });

  it('plays every belt of the range and finishes', () => {
    expect(result.spaceSize).toBe(25);
    expect(result.searched + result.rejected).toBe(25);
    expect(result.complete).toBe(true);
    expect(result.stoppedBy).toBeNull();
  });

  it("finds lesson 1's fixed belt, with how it won", () => {
    const found = result.wins.find((w) => key(w.belt) === key(plan.fixedBelt));
    expect(found).toBeDefined();
    expect(found?.reason).toBe('KNOCKOUT');
    expect(found?.enemyTiles).toBe(0);
    expect(found?.rounds).toBeLessThanOrEqual(plan.match.maxRounds);
  });

  it('does not report the start belt, which the lesson proves does not win', () => {
    expect(result.wins.some((w) => key(w.belt) === key(plan.startBelt))).toBe(false);
  });

  it('only reports belts the Player really wins (checked with runLesson)', () => {
    expect(result.wins.length).toBeGreaterThan(0);
    for (const win of result.wins) {
      const run = runLesson(plan.match, win.belt);
      expect(run.winner).toBe('PLAYER');
      expect(run.reason).toBe(win.reason);
      expect(run.rounds).toBe(win.rounds);
      expect(run.turns).toBe(win.turns);
    }
  });

  it('misses no win among the belts it played (a brute-force pass with runLesson agrees)', () => {
    const expected = beltOptions(PEEK_BONK)
      .flatMap((a) => beltOptions(PEEK_BONK).map((b) => [a, b] as const))
      .filter(([a, b]) => runLesson(plan.match, [a, b]).winner === 'PLAYER')
      .map(([a, b]) => key([a, b]));
    expect(result.wins.map((w) => key(w.belt))).toEqual(expected);
  });
});

describe('searchWins order, determinism and budget', () => {
  it('gives the same output for the same input', () => {
    const a = searchWins(TINY, { maxLength: 3 });
    const b = searchWins(TINY, { maxLength: 3 });
    expect(b).toEqual(a);
  });

  it('lists shorter belts first', () => {
    const lengths = searchWins(TINY, { maxLength: 3 }).wins.map((w) => w.belt.length);
    expect(lengths).toEqual([...lengths].sort((x, y) => x - y));
  });

  it('stops at the match budget and says so', () => {
    const cut = searchWins(TINY, { maxLength: 3, budgetMatches: 10 });
    expect(cut.searched).toBe(10);
    expect(cut.complete).toBe(false);
    expect(cut.stoppedBy).toBe('budget-matches');
    const full = searchWins(TINY, { maxLength: 3 });
    expect(full.complete).toBe(true);
    expect(full.searched + full.rejected).toBe(150);
    // The cut search is a prefix of the full one.
    expect(full.wins.slice(0, cut.wins.length)).toEqual(cut.wins);
  });

  it('stops at the time budget and says so', () => {
    const cut = searchWins(TINY, { maxLength: 4, budgetMs: 0 });
    expect(cut.complete).toBe(false);
    expect(cut.stoppedBy).toBe('budget-time');
    expect(cut.searched).toBe(0);
  });

  it('clamps the lengths to the engine range and uses `stickers` over `allowed`', () => {
    const clamped = searchWins(TINY, { minLength: 0, maxLength: 99, budgetMatches: 1 });
    expect(clamped.minLength).toBe(2);
    expect(clamped.maxLength).toBe(6);
    const own = searchWins(TINY, { minLength: 2, maxLength: 2, stickers: ['BONK_HAMMER'] });
    expect(own.spaceSize).toBe(1);
  });

  it('handles an empty sticker list without playing anything', () => {
    const none = searchWins({ match: plan.match, allowed: [] });
    expect(none.searched).toBe(0);
    expect(none.complete).toBe(true);
    expect(none.wins).toEqual([]);
  });

  it('counts belts the engine refuses as rejected and does not spend budget on them', () => {
    const overlapping: SearchTarget = { match: { ...plan.match, enemyHead: plan.match.playerHead }, allowed: PEEK_BONK };
    const result = searchWins(overlapping, { minLength: 2, maxLength: 2, budgetMatches: 1 });
    expect(result.rejected).toBe(25);
    expect(result.searched).toBe(0);
    expect(result.complete).toBe(true);
  });
});

describe('playBelt', () => {
  it('returns null for a belt that does not win and "rejected" for a belt the engine refuses', () => {
    expect(playBelt(plan.match, plan.startBelt)).toBeNull();
    expect(playBelt({ ...plan.match, enemyHead: plan.match.playerHead }, plan.startBelt)).toBe('rejected');
  });
});

describe('summarize', () => {
  const result = searchWins(TINY, { maxLength: 3 });
  const summary = summarize(result);

  it('counts the winning belts and the win rate among the belts played', () => {
    expect(summary.winningBelts).toBe(result.wins.length);
    expect(summary.searched).toBe(result.searched);
    expect(summary.winRatePercent).toBe(Math.round((result.wins.length / result.searched) * 10000) / 100);
    expect(summary.knockoutWins).toBe(result.wins.filter((w) => w.reason === 'KNOCKOUT').length);
    expect(summary.complete).toBe(true);
    expect(summary.coverage).toBe(100);
  });

  it('picks the shortest and the fastest win', () => {
    expect(summary.shortest).not.toBeNull();
    const fewest = Math.min(...result.wins.map((w) => w.belt.length));
    expect(summary.shortest?.belt.length).toBe(fewest);
    const quickest = Math.min(...result.wins.map((w) => w.rounds));
    expect(summary.fastest?.rounds).toBe(quickest);
    // Among belts of the same length the shortest win is the fastest of them.
    expect(summary.shortest?.rounds).toBe(Math.min(...result.wins.filter((w) => w.belt.length === fewest).map((w) => w.rounds)));
  });

  it('reports a level with no win as 0 percent with no best belts, and a cut search as incomplete', () => {
    const none = summarize(searchWins({ match: plan.match, allowed: ['SHELL_HIDE'] }, { maxLength: 3 }));
    expect(none.winningBelts).toBe(0);
    expect(none.winRatePercent).toBe(0);
    expect(none.shortest).toBeNull();
    expect(none.fastest).toBeNull();
    const cut = summarize(searchWins(TINY, { maxLength: 3, budgetMatches: 15 }));
    expect(cut.complete).toBe(false);
    expect(cut.coverage).toBeCloseTo(10, 5);
    expect(cut.stoppedBy).toBe('budget-matches');
  });

  it('gives a null rate when nothing was played', () => {
    expect(summarize(searchWins({ match: plan.match, allowed: [] })).winRatePercent).toBeNull();
  });
});
