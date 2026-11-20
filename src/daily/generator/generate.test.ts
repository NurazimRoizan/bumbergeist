import { describe, expect, it, vi } from 'vitest';
import { playBelt, searchWins, spaceSizeOf, beltOptions } from '../../campaign/lab/search';
import type { WinRecord } from '../../campaign/lab/search';
import type { BeltEntry, StickerType } from '../../core';
import { starsFor } from '../../campaign/stars';
import { labelForIndex } from '../pool';
import { puzzleToLevel, resolveRules, validatePuzzle } from '../puzzle';
import { buildCandidate } from './candidates';
import { DEFAULT_PARAMS, DEFAULT_WINDOWS, IDEAL_LENGTH, beltAt, chooseSolution, evaluateCandidate, generatePool, generateSlot, puzzleKey, searchLengthFor } from './generate';
import type { GenerateParams } from './generate';
import { parsePoolJson } from './load';
import { serializePool } from './cli';

// These run real searches (about 3 ms a match); leave room on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

/** Wide windows and a small budget, so a test finds a puzzle in a few candidates. */
const QUICK: GenerateParams = {
  ...DEFAULT_PARAMS,
  budgetMatches: 200,
  maxAttempts: 40,
  screenSamples: 0,
  windows: {
    easy: { minPercent: 0.05, maxPercent: 100, minWins: 2 },
    medium: { minPercent: 0.05, maxPercent: 100, minWins: 2 },
    hard: { minPercent: 0.05, maxPercent: 100, minWins: 2 },
  },
};

/** One small pool, generated once and shared by the tests that only need real, proved puzzles. */
let shared: ReturnType<typeof generatePool> | null = null;
const sharedPool = (): ReturnType<typeof generatePool> => (shared ??= generatePool(3, QUICK));

describe('labelForIndex (D104)', () => {
  it('follows the weekday from 2026-01-01, a Thursday', () => {
    const labels = Array.from({ length: 14 }, (_, i) => labelForIndex(i));
    expect(labels.slice(0, 7)).toEqual(['medium', 'medium', 'hard', 'hard', 'easy', 'easy', 'medium']);
    expect(labels.slice(7)).toEqual(labels.slice(0, 7));
  });
});

describe('searchLengthFor', () => {
  it('takes the longest belt whose whole search fits the budget, between 2 and the belt limit', () => {
    expect(searchLengthFor(20, 6, 4000)).toBe(3); // 8 stickers: 8420 matches, over the budget but allowed so a 3-sticker answer can be found
    expect(searchLengthFor(20, 2, 4000)).toBe(2);
    expect(searchLengthFor(40, 6, 4000)).toBe(2); // 40^2 + 40^3 is far too many
    expect(searchLengthFor(14, 6, 4000)).toBe(3);
    expect(searchLengthFor(9, 6, 8000)).toBe(4);
    expect(searchLengthFor(9, 3, 100000)).toBe(3);
    expect(searchLengthFor(50, 6, 100)).toBe(2);
    expect(IDEAL_LENGTH).toBe(3);
  });
});

describe('chooseSolution', () => {
  const entry = (type: StickerType): BeltEntry => ({ type, direction: 'UP' });
  const win = (types: StickerType[], rounds: number, reason: WinRecord['reason']): WinRecord => ({
    belt: types.map(entry),
    rounds,
    turns: rounds * 2,
    reason,
    playerTiles: 10,
    enemyTiles: reason === 'KNOCKOUT' ? 0 : 4,
  });
  const MAX = 40;

  it('prefers a knockout to a faster or shorter win on tiles', () => {
    const wins = [win(['PEEK_HOP', 'CLONE_EGG'], 40, 'TIME_LIMIT'), win(['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'], 18, 'KNOCKOUT')];
    const chosen = chooseSolution(wins, null, MAX);
    expect(chosen?.win.reason).toBe('KNOCKOUT');
    expect(chosen?.goal).toBeNull();
  });

  it('prefers 3 stickers to 2, and to 4 (the ideal length, never shown to the player)', () => {
    const two = win(['PEEK_HOP', 'BONK_HAMMER'], 10, 'KNOCKOUT');
    const three = win(['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'], 20, 'KNOCKOUT');
    const four = win(['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG', 'SHELL_HIDE'], 8, 'KNOCKOUT');
    expect(chooseSolution([two, four, three], null, MAX)?.win).toBe(three);
    expect(chooseSolution([four, two], null, MAX)?.win).toBe(two); // no 3: the shortest
  });

  it('with a goal sticker, uses the best knockout that has it and sets the deadline a few rounds after it', () => {
    const plain = win(['PEEK_HOP', 'BONK_HAMMER', 'SHELL_HIDE'], 12, 'KNOCKOUT');
    const withFar = win(['PEEK_FAR', 'BONK_HAMMER', 'CLONE_EGG'], 15, 'KNOCKOUT');
    const chosen = chooseSolution([plain, withFar], 'PEEK_FAR', MAX);
    expect(chosen?.win).toBe(withFar);
    expect(chosen?.goal).toEqual({ sticker: 'PEEK_FAR', withinRounds: 18 });
    expect((chosen?.goal?.withinRounds ?? 99) < MAX).toBe(true);
  });

  it('drops a goal that only a tile win could meet when a knockout exists', () => {
    const ko = win(['PEEK_HOP', 'BONK_HAMMER', 'SHELL_HIDE'], 12, 'KNOCKOUT');
    const tiles = win(['PEEK_FAR', 'CLONE_EGG', 'SHELL_HIDE'], MAX, 'TIME_LIMIT');
    const chosen = chooseSolution([ko, tiles], 'PEEK_FAR', MAX);
    expect(chosen?.win).toBe(ko);
    expect(chosen?.goal).toBeNull();
  });

  it('ignores a win recorded in round 0, which cannot be a par', () => {
    const instant = win(['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'], 0, 'KNOCKOUT');
    const normal = win(['PEEK_FAR', 'BONK_HAMMER', 'CLONE_EGG'], 14, 'KNOCKOUT');
    expect(chooseSolution([instant, normal], null, MAX)?.win).toBe(normal);
    expect(chooseSolution([instant], null, MAX)).toBeNull();
  });

  it('gives a tile-only puzzle a goal on its first sticker, and nothing when there is no win', () => {
    const tiles = win(['PEEK_FAR', 'CLONE_EGG', 'SHELL_HIDE'], MAX, 'TIME_LIMIT');
    expect(chooseSolution([tiles], null, MAX)?.goal).toEqual({ sticker: 'PEEK_FAR', withinRounds: MAX });
    expect(chooseSolution([], 'PEEK_FAR', MAX)).toBeNull();
  });
});

describe('windows', () => {
  it('easy stops at 60% (task 2.3), and the labels do not overlap', () => {
    expect(DEFAULT_WINDOWS.easy.maxPercent).toBe(60);
    expect(DEFAULT_WINDOWS.medium.maxPercent).toBeLessThanOrEqual(DEFAULT_WINDOWS.easy.minPercent);
    expect(DEFAULT_WINDOWS.hard.maxPercent).toBeLessThanOrEqual(DEFAULT_WINDOWS.medium.minPercent);
  });
});

describe('beltAt', () => {
  it('walks the same belts in the same order as the lab search', () => {
    const c = buildCandidate(11, 'easy');
    const allowed = ['PEEK_SPIN', 'BONK_HAMMER', 'SHELL_HIDE'] as const;
    const options = beltOptions(allowed);
    const size = spaceSizeOf(options.length, 2, 3);
    const viaIndex = [];
    for (let i = 0; i < size; i++) {
      const belt = beltAt(options, 2, 3, i);
      const played = playBelt(c.match, belt);
      if (played !== null && played !== 'rejected') viaIndex.push(played.belt);
    }
    const searched = searchWins({ match: c.match, allowed }, { minLength: 2, maxLength: 3 });
    expect(viaIndex).toEqual(searched.wins.map((w) => w.belt));
    expect(beltAt(options, 2, 3, size)).toEqual([]);
  });
});

describe('evaluateCandidate', () => {
  it('keeps a puzzle only with a proved solution, a losing start belt and the rules respected', () => {
    let kept = 0;
    const extra = [4, 5].map((i) => generateSlot(i, QUICK).puzzle);
    for (const puzzle of [...sharedPool().puzzles, ...extra]) {
      if (puzzle === null) continue;
      kept++;
      const { allowed, maxLength } = resolveRules(puzzle.rules);
      expect(validatePuzzle(puzzle)).toEqual([]);
      expect(puzzle.solution.length).toBeLessThanOrEqual(maxLength);
      expect(puzzle.solution.every((e) => allowed.includes(e.type))).toBe(true);
      expect(puzzle.startBelt.every((e) => allowed.includes(e.type))).toBe(true);
      expect(puzzle.startBelt.length).toBeLessThanOrEqual(maxLength);
      // The real engine says the start belt does not win and the solution does, as recorded.
      expect(playBelt(puzzle.match, puzzle.startBelt)).toBeNull();
      const won = playBelt(puzzle.match, puzzle.solution);
      expect(won).not.toBeNull();
      expect(won).not.toBe('rejected');
      if (won !== null && won !== 'rejected') {
        expect(won.rounds).toBe(puzzle.par.rounds);
        expect(won.reason).toBe(puzzle.par.reason);
        expect(won.rounds).toBeLessThanOrEqual(puzzle.match.maxRounds);
        // Three stars can be earned by the solution itself.
        expect(starsFor(puzzleToLevel(puzzle), { winner: 'PLAYER', reason: won.reason, rounds: won.rounds, belt: puzzle.solution })).toBe(3);
      }
      if (puzzle.starGoal !== undefined) {
        expect(allowed).toContain(puzzle.starGoal.sticker);
        expect(puzzle.solution.some((e) => e.type === puzzle.starGoal?.sticker)).toBe(true);
        expect(puzzle.starGoal.withinRounds).toBeLessThanOrEqual(puzzle.match.maxRounds);
      }
    }
    expect(kept).toBeGreaterThan(3);
  });

  it('drops a candidate with no winning belt, and one outside its label window', () => {
    const drops = new Set<string | null>();
    for (let seed = 1; seed <= 6; seed++) {
      const strict: GenerateParams = { ...QUICK, windows: { ...QUICK.windows, easy: { minPercent: 99, maxPercent: 100, minWins: 2 } } };
      drops.add(evaluateCandidate(buildCandidate(seed, 'easy'), 0, strict).drop);
    }
    expect(drops.has('no-win') || drops.has('rate-low')).toBe(true);
    expect([...drops].every((d) => d === 'no-win' || d === 'rate-low' || d === 'few-wins' || d === 'rate-high')).toBe(true);
  });

  it('the sampling pre-screen drops a far-too-easy candidate without the full search', () => {
    const screened: GenerateParams = {
      ...QUICK,
      screenSamples: 60,
      windows: { ...QUICK.windows, easy: { minPercent: 0, maxPercent: 0.1, minWins: 1 } },
    };
    const tooEasy = [];
    for (let seed = 1; seed <= 5; seed++) {
      const ev = evaluateCandidate(buildCandidate(seed, 'easy'), 0, screened);
      if (ev.drop === 'rate-high' && ev.detail === 'sample') tooEasy.push(seed);
    }
    expect(tooEasy.length).toBeGreaterThan(0);
  });
});

describe('generateSlot and generatePool', () => {
  it('is deterministic: the same parameters give the same slot', () => {
    const a = generateSlot(4, QUICK);
    const b = generateSlot(4, QUICK);
    expect(a.puzzle).not.toBeNull();
    expect(a.puzzle).toEqual(b.puzzle);
    expect(a.puzzle?.label).toBe('easy');
    expect(a.puzzle?.id).toBe('D-005');
  });

  it('a different seed gives a different pool', () => {
    const a = generateSlot(4, QUICK).puzzle;
    const b = generateSlot(4, { ...QUICK, seed: 2 }).puzzle;
    expect(a?.seed).not.toBe(b?.seed);
  });

  it('skips a puzzle that repeats an earlier one', () => {
    const first = generateSlot(4, QUICK).puzzle;
    expect(first).not.toBeNull();
    if (first === null) return;
    const again = generateSlot(4, QUICK, new Set([puzzleKey(first)]));
    expect(again.puzzle).not.toBeNull();
    expect(again.puzzle).not.toEqual(first);
    expect(again.drops.duplicate).toBe(1);
  });

  it('writes the same pool whether it runs at once or in two steps (resume)', () => {
    const whole = sharedPool();
    const resumed = generatePool(3, QUICK, { existing: whole.puzzles.slice(0, 2) });
    expect(whole.stoppedBy).toBeNull();
    expect(whole.puzzles).toHaveLength(3);
    expect(resumed.puzzles).toEqual(whole.puzzles);
    expect(serializePool(resumed.puzzles)).toBe(serializePool(whole.puzzles));
    // Labels and ids line up with the weekday of the slot (D104).
    expect(whole.puzzles.map((p) => p.label)).toEqual(['medium', 'medium', 'hard']);
    expect(whole.puzzles.map((p) => p.id)).toEqual(['D-001', 'D-002', 'D-003']);
    expect(new Set(whole.puzzles.map(puzzleKey)).size).toBe(3);
  });

  it('stops at the time limit and keeps what it has', () => {
    let clock = 0;
    const now = (): number => (clock += 100);
    const run = generatePool(5, QUICK, { timeLimitMs: 250, now });
    expect(run.stoppedBy).toBe('time-limit');
    expect(run.puzzles.length).toBeLessThan(5);
  });

  it('reports a slot that finds nothing instead of looping', () => {
    const impossible: GenerateParams = { ...QUICK, maxAttempts: 3, windows: { ...QUICK.windows, medium: { minPercent: 101, maxPercent: 200, minWins: 1 } } };
    const run = generatePool(2, impossible);
    expect(run.stoppedBy).toBe('no-puzzle-found');
    expect(run.puzzles).toHaveLength(0);
    expect(run.slots[0]?.attempts).toBe(3);
  });
});

describe('pool file', () => {
  it('round-trips through the saved text, and rejects a broken file', () => {
    const { puzzles } = sharedPool();
    const text = serializePool(puzzles);
    expect(text.endsWith('\n')).toBe(true);
    expect(parsePoolJson(text)).toEqual(puzzles);
    expect(() => parsePoolJson('{}')).toThrow();
    expect(() => parsePoolJson('[{"id":"x"}]')).toThrow(/not a puzzle/);
    const first = puzzles[0];
    if (first === undefined) throw new Error('no puzzle');
    expect(() => parsePoolJson(JSON.stringify([{ ...first, solution: [first.solution[0]] }]))).toThrow(/not valid/);
  });
});
