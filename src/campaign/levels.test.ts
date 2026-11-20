import { describe, expect, it } from 'vitest';
import { STICKER_TYPES } from '../core';
import type { BeltEntry, StickerType } from '../core';
import { DEFAULT_PLAYER_BELT } from '../store/useGameStore';
import { runLesson } from '../tutorial/lessonMatch';
import { winsByOrder } from './lab/reorder';
import { wrapBonks } from './lab/wrap';
import { CHAPTERS, LEVELS, STARTER_STICKERS, levelById, levelsOfChapter } from './levels';
import { starsFor } from './stars';
import { validateLevel } from './validate';

const wonBy = (level: (typeof LEVELS)[number], belt: readonly BeltEntry[]) => runLesson(level.match, belt);

/** The default belt's stickers in their default order (what a new player starts with). */
const DEFAULT_ORDER: StickerType[] = DEFAULT_PLAYER_BELT.map((entry) => entry.type);

describe('the level list', () => {
  it('has levels, with unique ids and numbers 1, 2, 3 ... in order', () => {
    expect(LEVELS.length).toBeGreaterThanOrEqual(4);
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
    expect(LEVELS.map((l) => l.number)).toEqual(LEVELS.map((_, i) => i + 1));
  });

  it('groups levels in chapters that exist, in order, and the chapters have names', () => {
    const chapters = LEVELS.map((l) => l.chapter);
    expect(chapters).toEqual([...chapters].sort((a, b) => a - b));
    for (const chapter of new Set(chapters)) expect(CHAPTERS.some((c) => c.number === chapter)).toBe(true);
    for (const chapter of CHAPTERS) {
      expect(chapter.name.trim().split(/\s+/).length).toBeLessThanOrEqual(3);
      expect(levelsOfChapter(chapter.number).length).toBeGreaterThan(0);
    }
  });

  it('finds a level by id', () => {
    expect(levelById('C1-1')?.number).toBe(1);
    expect(levelById('nope')).toBeUndefined();
  });

});

describe.each(LEVELS.map((l) => [l.id, l] as const))('level %s', (_id, level) => {
  it('passes the validator', () => {
    expect(validateLevel(level)).toEqual([]);
  });

  it('is won by its solution within the round limit, with allowed stickers only (requirement 3.1)', () => {
    const run = wonBy(level, level.solution);
    expect(run.winner).toBe('PLAYER');
    expect(run.rounds).toBeLessThanOrEqual(level.match.maxRounds);
    expect(level.solution.every((entry) => level.allowed.includes(entry.type))).toBe(true);
  });

  it("has a par that is exactly what the solution makes (requirement 3.3)", () => {
    const run = wonBy(level, level.solution);
    expect(level.par).toEqual({ rounds: run.rounds, beltLength: level.solution.length, reason: run.reason });
  });

  it('is not already won by its start belt, unless it is a gift (requirement 3.2, D82)', () => {
    if (level.gift === true) return; // a gift may win at once (the next test checks the first one does)
    expect(wonBy(level, level.startBelt).winner).not.toBe('PLAYER');
  });

  it('does not hand the player the answer: the start belt is not the solution', () => {
    const key = (belt: readonly BeltEntry[]) => belt.map((e) => `${e.type}:${e.direction}`).join(',');
    expect(key(level.startBelt)).not.toBe(key(level.solution));
  });

  it('unlocks nothing that is already a starter sticker', () => {
    expect(level.unlocks.every((t) => !STARTER_STICKERS.includes(t))).toBe(true);
  });
});

describe('the sticker order (D81, D82)', () => {
  it('a level allows only the starter stickers and what EARLIER levels unlocked, and each sticker is unlocked once', () => {
    const available = new Set<StickerType>(STARTER_STICKERS);
    for (const level of LEVELS) {
      for (const t of level.allowed) expect(available.has(t), `${level.id} allows ${t} before it is unlocked`).toBe(true);
      for (const t of level.unlocks) {
        expect(available.has(t), `${level.id} unlocks ${t} twice`).toBe(false);
        available.add(t);
      }
    }
  });
});

describe('gifts', () => {
  it('only the first level of a chapter is a gift', () => {
    for (const level of LEVELS.filter((l) => l.gift === true)) {
      expect(levelsOfChapter(level.chapter)[0]?.id).toBe(level.id);
    }
  });

  it('the first level of the campaign is a gift that its start belt really wins (a first win for a child)', () => {
    const first = LEVELS[0]!;
    expect(first.gift).toBe(true);
    expect(wonBy(first, first.startBelt).winner).toBe('PLAYER');
  });
});

describe('chapter 1 is gentle (D81, D84)', () => {
  it('uses only the three starter stickers; only its last level unlocks one (the reward for finishing it)', () => {
    const one = levelsOfChapter(1);
    for (const level of one) expect([...level.allowed].sort()).toEqual([...STARTER_STICKERS].sort());
    for (const level of one.slice(0, -1)) expect(level.unlocks).toEqual([]);
    expect(one.at(-1)?.unlocks).toHaveLength(1);
  });
});

describe('sticker names and text', () => {
  it('every level has a one-sentence hint (D95)', () => {
    for (const level of LEVELS) {
      expect(level.hint, level.id).toBeDefined();
      expect((level.hint ?? '').split(/[.!?]\s/).length, level.id).toBeLessThanOrEqual(2);
    }
  });

  it('only uses known stickers', () => {
    for (const level of LEVELS) {
      for (const belt of [level.startBelt, level.solution, level.match.enemyBelt]) {
        for (const entry of belt) expect(STICKER_TYPES).toContain(entry.type);
      }
    }
  });

  it('never says an opponent cannot be beaten (core rule for blurbs)', () => {
    for (const level of LEVELS) expect(level.blurb.toLowerCase()).not.toMatch(/unbeat|impossible|cannot be/);
  });
});

describe('needing a re-order (D82)', () => {
  it('every level flagged `reorder` loses with the default order in every direction and wins with another order', () => {
    for (const level of LEVELS.filter((l) => l.reorder === true)) {
      const [asDefault, ...others] = winsByOrder(level.match, DEFAULT_ORDER);
      expect(asDefault?.wins, `${level.id}: the default order must always lose`).toBe(0);
      expect(others.some((o) => o.wins > 0), `${level.id}: some other order must win`).toBe(true);
      const solutionOrder = level.solution.map((e) => e.type).join();
      expect(solutionOrder).not.toBe(DEFAULT_ORDER.join());
    }
  });
});

describe('the over-the-edge level (D87)', () => {
  const edge = LEVELS.filter((l) => l.wrap === true);

  it('exists once', () => {
    expect(edge).toHaveLength(1);
  });

  it.each(edge.map((l) => [l.id, l] as const))('%s: the start belt loses and the enemy bonks it across a board edge', (_id, level) => {
    expect(wonBy(level, level.startBelt).winner).not.toBe('PLAYER');
    const wraps = wrapBonks(level.match, level.startBelt).filter((w) => w.by === 'ENEMY');
    expect(wraps.length).toBeGreaterThan(0);
    for (const w of wraps) expect(w.flatDistance).toBeGreaterThan(3);
  });
});

describe('the re-order level exists (D82)', () => {
  it('at least one level is flagged and it is not in chapter 1 (chapter 1 stays gentle, D84)', () => {
    const flagged = LEVELS.filter((l) => l.reorder === true);
    expect(flagged.length).toBeGreaterThan(0);
    expect(flagged.every((l) => l.chapter > 1)).toBe(true);
  });
});

describe('start cells vary (D87)', () => {
  it('uses at least five different player start cells, including the middle and a corner', () => {
    const heads = new Set(LEVELS.map((l) => l.match.playerHead));
    expect(heads.size).toBeGreaterThanOrEqual(5);
    expect([26, 27, 34, 29, 37].some((h) => heads.has(h))).toBe(true);
    expect([0, 7, 56, 63].some((h) => heads.has(h))).toBe(true);
  });
});

describe('stickers are a reward, not a requirement (D85)', () => {
  const NEWEST = (level: (typeof LEVELS)[number]): StickerType | undefined => {
    const earlier = LEVELS.filter((l) => l.number < level.number);
    return earlier.flatMap((l) => l.unlocks).at(-1);
  };

  it('a level that practises a sticker comes right after the level that unlocked it, and its solution uses it', () => {
    for (const level of LEVELS.filter((l) => l.practices !== undefined)) {
      const previous = LEVELS.find((l) => l.number === level.number - 1);
      expect(previous?.unlocks, level.id).toContain(level.practices);
      expect(level.solution.some((e) => e.type === level.practices), level.id).toBe(true);
    }
  });

  it('every level right after an unlock practises that sticker', () => {
    for (const level of LEVELS) {
      const previous = LEVELS.find((l) => l.number === level.number - 1);
      const unlocked = previous?.unlocks[0];
      if (unlocked !== undefined) expect(level.practices, level.id).toBe(unlocked);
    }
  });

  it('every level outside chapter 5 allows everything unlocked so far, so the player keeps every tool (D85, D86)', () => {
    for (const level of LEVELS.filter((l) => l.chapter < 5)) {
      const unlocked = new Set<StickerType>([...STARTER_STICKERS, ...LEVELS.filter((l) => l.number < level.number).flatMap((l) => l.unlocks)]);
      expect([...level.allowed].sort(), level.id).toEqual([...unlocked].sort());
      expect(NEWEST(level) === undefined || level.allowed.includes(NEWEST(level)!)).toBe(true);
    }
  });

  it('chapter 5 starts with all eight stickers unlocked and limits each level to fewer', () => {
    const unlocked = new Set<StickerType>([...STARTER_STICKERS, ...LEVELS.filter((l) => l.chapter < 5).flatMap((l) => l.unlocks)]);
    expect(unlocked.size).toBe(STICKER_TYPES.length);
    const five = levelsOfChapter(5);
    expect(five.length).toBeGreaterThan(0);
    for (const level of five) expect(level.allowed.length, level.id).toBeLessThan(STICKER_TYPES.length);
    expect(new Set(five.map((l) => [...l.allowed].sort().join())).size).toBe(five.length);
  });
});
describe('star goals (D90)', () => {
  const goals = LEVELS.filter((l) => l.starGoal !== undefined);

  it('every level that practises a sticker has a star goal for that sticker', () => {
    for (const level of LEVELS.filter((l) => l.practices !== undefined)) {
      expect(level.starGoal?.sticker, level.id).toBe(level.practices);
    }
  });

  it.each(goals.map((l) => [l.id, l] as const))('%s: the goal is allowed, inside the round limit, and the solution earns 3 stars', (_id, level) => {
    const goal = level.starGoal!;
    expect(level.allowed).toContain(goal.sticker);
    expect(goal.withinRounds).toBeLessThanOrEqual(level.match.maxRounds);
    const run = wonBy(level, level.solution);
    expect(starsFor(level, { winner: run.winner, reason: run.reason, rounds: run.rounds, belt: level.solution })).toBe(3);
  });

  it.each(LEVELS.map((l) => [l.id, l] as const))('%s: its solution earns 3 stars', (_id, level) => {
    const run = wonBy(level, level.solution);
    expect(starsFor(level, { winner: run.winner, reason: run.reason, rounds: run.rounds, belt: level.solution })).toBe(3);
  });
});