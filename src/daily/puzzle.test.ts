import { describe, expect, it } from 'vitest';
import { MAX_BELT_LENGTH, STICKER_TYPES } from '../core';
import { levelById } from '../campaign/levels';
import { validateLevel } from '../campaign/validate';
import { puzzleToLevel, resolveRules } from './puzzle';
import type { DailyPuzzle } from './puzzle';

const base = levelById('C1-1');
if (base === undefined) throw new Error('level C1-1 is missing');

const PUZZLE: DailyPuzzle = {
  id: 'D-007',
  seed: 7,
  label: 'medium',
  match: base.match,
  rules: { allowed: base.allowed, maxLength: base.solution.length },
  startBelt: base.startBelt,
  solution: base.solution,
  par: base.par,
};

describe('resolveRules', () => {
  it('fills a missing rule with no limit: all eight stickers, a belt of 6', () => {
    expect(resolveRules({})).toEqual({ allowed: STICKER_TYPES, maxLength: MAX_BELT_LENGTH });
  });

  it('keeps the rules that are set, each one on its own', () => {
    expect(resolveRules({ maxLength: 3 })).toEqual({ allowed: STICKER_TYPES, maxLength: 3 });
    expect(resolveRules({ allowed: ['PEEK_HOP', 'BONK_HAMMER'] })).toEqual({ allowed: ['PEEK_HOP', 'BONK_HAMMER'], maxLength: MAX_BELT_LENGTH });
  });
});

describe('puzzleToLevel', () => {
  it('gives a level the campaign validator accepts, with no unlocks', () => {
    const level = puzzleToLevel(PUZZLE);
    expect(validateLevel(level)).toEqual([]);
    expect(level.unlocks).toEqual([]);
    expect(level.number).toBe(7);
    expect(level.allowed).toEqual(base.allowed);
  });

  it('uses all eight stickers when the puzzle sets no allowed rule, and carries a star goal only when there is one', () => {
    expect(puzzleToLevel({ ...PUZZLE, rules: {} }).allowed).toEqual(STICKER_TYPES);
    expect('starGoal' in puzzleToLevel(PUZZLE)).toBe(false);
    const goal = { sticker: base.solution[0]?.type ?? 'PEEK_HOP', withinRounds: base.par.rounds };
    expect(puzzleToLevel({ ...PUZZLE, starGoal: goal }).starGoal).toEqual(goal);
  });
});
