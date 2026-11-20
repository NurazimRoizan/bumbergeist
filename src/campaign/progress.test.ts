import { describe, expect, it } from 'vitest';
import type { BeltEntry } from '../core';
import { LEVELS, STARTER_STICKERS, levelById } from './levels';
import {
  EMPTY_PROGRESS,
  currentLevelId,
  newlyUnlocked,
  parseProgress,
  recordOf,
  recordResult,
  serializeProgress,
  unlockedLevels,
  unlockedStickers,
  usableStickers,
  withLastBelt,
} from './progress';
import type { MatchOutcome } from './stars';

const L1 = levelById('C1-1')!;
const L6 = levelById('C1-6')!;
const BELT: BeltEntry[] = [{ type: 'PEEK_HOP', direction: 'DOWN' }, { type: 'BONK_HAMMER', direction: 'UP' }];
const win = (patch: Partial<MatchOutcome> = {}): MatchOutcome => ({ winner: 'PLAYER', reason: 'KNOCKOUT', rounds: 10, belt: BELT, ...patch });
const loss: MatchOutcome = { winner: 'ENEMY', reason: 'KNOCKOUT', rounds: 5, belt: BELT };

/** Progress where levels 1..n are won (1 star each, on tiles). */
const wonUpTo = (n: number) =>
  LEVELS.slice(0, n).reduce((p, level) => recordResult(p, level, win({ reason: 'TIME_LIMIT', rounds: level.match.maxRounds })), EMPTY_PROGRESS);

describe('parseProgress', () => {
  it('gives empty progress for nothing, junk, another version or the wrong shape', () => {
    for (const raw of [null, '', 'not json', '42', '[]', '{"version":2,"levels":{}}', '{"version":1}', '{"version":1,"levels":[]}']) {
      expect(parseProgress(raw)).toEqual(EMPTY_PROGRESS);
    }
  });

  it('reads back what was written', () => {
    const p = recordResult(EMPTY_PROGRESS, L1, win());
    expect(parseProgress(serializeProgress(p))).toEqual(p);
  });

  it('drops unknown level ids and bad records one by one', () => {
    const raw = JSON.stringify({
      version: 1,
      levels: {
        'C1-1': { stars: 2, bestRounds: 9, bestLength: 2, lastBelt: BELT },
        'C9-9': { stars: 3, bestRounds: 1, bestLength: 2, lastBelt: BELT },
        'C1-2': 'oops',
      },
    });
    const p = parseProgress(raw);
    expect(Object.keys(p.levels)).toEqual(['C1-1']);
    expect(recordOf(p, 'C1-1')).toEqual({ stars: 2, bestRounds: 9, bestLength: 2, lastBelt: BELT });
  });

  it('falls back field by field: bad stars, rounds, lengths and belts', () => {
    const raw = JSON.stringify({
      version: 1,
      levels: {
        'C1-1': { stars: 7, bestRounds: 9, bestLength: 2, lastBelt: [{ type: 'NOPE', direction: 'UP' }, BELT[1]] },
        'C1-2': { stars: 1, bestRounds: -3, bestLength: 9, lastBelt: [BELT[0]] },
        'C1-3': { stars: 2, bestRounds: 4.5, bestLength: 3, lastBelt: [{ type: 'PEEK_HOP', direction: 'SIDEWAYS' }, BELT[1]] },
      },
    });
    const p = parseProgress(raw);
    // Stars 7 is not a star count: the level counts as not won, so its bests are dropped too.
    expect(recordOf(p, 'C1-1')).toEqual({ stars: 0, bestRounds: null, bestLength: null, lastBelt: null });
    expect(recordOf(p, 'C1-2')).toEqual({ stars: 1, bestRounds: null, bestLength: null, lastBelt: null });
    expect(recordOf(p, 'C1-3')).toEqual({ stars: 2, bestRounds: null, bestLength: 3, lastBelt: null });
  });
});

describe('recordResult', () => {
  it('records stars, the best rounds, the shortest winning belt and the last belt', () => {
    const p = recordResult(EMPTY_PROGRESS, L1, win({ rounds: 12 }));
    expect(recordOf(p, L1.id)).toEqual({ stars: 3, bestRounds: 12, bestLength: 2, lastBelt: BELT });
  });

  it('never lowers stars or worsens the bests, but always keeps the last belt', () => {
    const three = recordResult(EMPTY_PROGRESS, L1, win({ rounds: 8 }));
    const longer: BeltEntry[] = [...BELT, { type: 'CLONE_EGG', direction: 'RIGHT' }];
    const slow = recordResult(three, L1, win({ reason: 'TIME_LIMIT', rounds: 20, belt: longer }));
    expect(recordOf(slow, L1.id)).toEqual({ stars: 3, bestRounds: 8, bestLength: 2, lastBelt: longer });
    const lost = recordResult(slow, L1, loss);
    expect(recordOf(lost, L1.id)).toEqual({ stars: 3, bestRounds: 8, bestLength: 2, lastBelt: BELT });
  });

  it('a loss on a new level records 0 stars and no bests', () => {
    expect(recordOf(recordResult(EMPTY_PROGRESS, L1, loss), L1.id)).toEqual({ stars: 0, bestRounds: null, bestLength: null, lastBelt: BELT });
  });

  it('does not change the progress it was given', () => {
    const before = EMPTY_PROGRESS;
    recordResult(before, L1, win());
    expect(before).toEqual({ version: 1, levels: {} });
  });

  it('withLastBelt keeps the result and changes only the belt', () => {
    const p = withLastBelt(recordResult(EMPTY_PROGRESS, L1, win()), L1.id, [BELT[1]!, BELT[0]!]);
    expect(recordOf(p, L1.id).stars).toBe(3);
    expect(recordOf(p, L1.id).lastBelt).toEqual([BELT[1], BELT[0]]);
  });
});

describe('unlocks (derived, never saved)', () => {
  it('opens level 1 only at first, then the next level after each win; a loss opens nothing', () => {
    expect([...unlockedLevels(EMPTY_PROGRESS)]).toEqual(['C1-1']);
    expect(unlockedLevels(recordResult(EMPTY_PROGRESS, L1, loss)).has('C1-2')).toBe(false);
    expect([...unlockedLevels(wonUpTo(2))]).toEqual(['C1-1', 'C1-2', 'C1-3']);
  });

  it('keeps every unlocked level open (replayable)', () => {
    const open = unlockedLevels(wonUpTo(5));
    for (const level of LEVELS.slice(0, 6)) expect(open.has(level.id)).toBe(true);
  });

  it('a level won out of order (old save) opens only its own next level', () => {
    const p = recordResult(EMPTY_PROGRESS, levelById('C2-1')!, win());
    const open = unlockedLevels(p);
    expect(open.has('C1-1')).toBe(true);
    expect(open.has('C2-2')).toBe(true);
    expect(open.has('C1-2')).toBe(false);
  });

  it('starts with the three starter stickers and adds a level\'s unlocks when it is won', () => {
    expect([...unlockedStickers(EMPTY_PROGRESS)].sort()).toEqual([...STARTER_STICKERS].sort());
    const before = wonUpTo(5);
    const after = recordResult(before, L6, win());
    expect(unlockedStickers(after).has('SHELL_HIDE')).toBe(true);
    expect(newlyUnlocked(before, after)).toEqual(['SHELL_HIDE']);
    expect(newlyUnlocked(after, recordResult(after, L6, win()))).toEqual([]);
  });

  it('winning every level unlocks all eight stickers', () => {
    expect(unlockedStickers(wonUpTo(LEVELS.length)).size).toBe(8);
  });

  it('limits a level to its allowed stickers that are unlocked', () => {
    const c51 = levelById('C5-1')!;
    expect(usableStickers(wonUpTo(LEVELS.length), c51).sort()).toEqual([...c51.allowed].sort());
    expect(usableStickers(EMPTY_PROGRESS, c51).sort()).toEqual(['BONK_HAMMER', 'PEEK_HOP']);
  });
});

describe('currentLevelId', () => {
  it('is the first open level not won yet, and the last level when all are won', () => {
    expect(currentLevelId(EMPTY_PROGRESS)).toBe('C1-1');
    expect(currentLevelId(wonUpTo(3))).toBe('C1-4');
    expect(currentLevelId(wonUpTo(LEVELS.length))).toBe(LEVELS.at(-1)!.id);
  });
});
