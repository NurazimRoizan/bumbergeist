import { describe, expect, it } from 'vitest';
import { levelById } from '../../campaign/levels';
import type { DailyPuzzle } from '../puzzle';
import { DEFAULT_ARGS, describePuzzle, parseGenArgs } from './cli';

describe('parseGenArgs', () => {
  it('has defaults: 406 puzzles into src/daily/pool.json', () => {
    const parsed = parseGenArgs([]);
    expect(parsed).toEqual({ ok: true, args: DEFAULT_ARGS });
    expect(DEFAULT_ARGS.count).toBe(406);
    expect(DEFAULT_ARGS.count % 7).toBe(0);
    expect(DEFAULT_ARGS.out).toBe('src/daily/pool.json');
  });

  it('reads every option', () => {
    const parsed = parseGenArgs(['--count', '14', '--seed', '9', '--time-limit', '30', '--budget', '2000', '--max-attempts', '50', '--out', 'x/pool.json', '--resume', '--dry-run', '--describe']);
    expect(parsed).toEqual({
      ok: true,
      args: { count: 14, seed: 9, timeLimitMinutes: 30, budget: 2000, maxAttempts: 50, out: 'x/pool.json', resume: true, dryRun: true, describe: true },
    });
  });

  it('says what is wrong with a bad word', () => {
    for (const words of [['--count'], ['--count', 'many'], ['--count', '0'], ['--seed', '-1'], ['--budget', '5'], ['--max-attempts', '1000'], ['--out'], ['--fast'], ['406']]) {
      const parsed = parseGenArgs(words);
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) expect(parsed.error.length).toBeGreaterThan(5);
    }
  });
});

describe('describePuzzle', () => {
  const level = levelById('C1-1');
  if (level === undefined) throw new Error('level C1-1 is missing');
  const puzzle: DailyPuzzle = {
    id: 'D-005',
    seed: 5,
    label: 'easy',
    match: level.match,
    rules: { allowed: ['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'], maxLength: 4 },
    startBelt: level.startBelt,
    solution: level.solution,
    par: level.par,
  };

  it('says the date, label, rules and answer in plain words', () => {
    const text = describePuzzle(puzzle, 4, 12.5);
    expect(text).toContain('D-005  2026-01-05 Mon  EASY  (12.50% of belts win)');
    expect(text).toContain('stickers: Peek, Mega Bonk, Clone Egg; belt: up to 4');
    expect(text).toContain('3 stars: knock them out by round');
    expect(text).toContain('solution:');
  });

  it('shows no limit as "all 8" and "up to 6", and a star goal in place of the knockout', () => {
    const text = describePuzzle({ ...puzzle, rules: {}, starGoal: { sticker: 'PEEK_FAR', withinRounds: 9 } }, 0);
    expect(text).toContain('stickers: all 8; belt: up to 6');
    expect(text).toContain('3 stars: win with Far Peek on the belt by round 9');
    expect(text).toContain('2026-01-01 Thu');
    expect(text).not.toContain('belts win');
  });
});
