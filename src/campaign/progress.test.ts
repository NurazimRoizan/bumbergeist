import { describe, expect, it } from 'vitest';
import type { BeltEntry } from '../core';
import { LEVELS, STARTER_STICKERS, levelById } from './levels';
import {
  EMPTY_PROGRESS,
  currentLevelId,
  SPEED_UNLOCKS,
  newlyUnlocked,
  newlyUnlockedSpeed,
  parseBelt,
  parseProgress,
  recordOf,
  recordResult,
  serializeProgress,
  unlockedLevels,
  unlockedSpeeds,
  unlockedStickers,
  usableStickers,
  withLastBelt,
} from './progress';
import type { MatchOutcome } from './stars';

const L1 = levelById('C1-1')!;
const L6 = levelById('C1-6')!;
const BELT: BeltEntry[] = [{ type: 'PEEK_HOP', direction: 'DOWN' }, { type: 'BONK_HAMMER', direction: 'UP' }];
// A knockout inside the level's par, so it earns 3 stars whatever the level's numbers are.
const win = (patch: Partial<MatchOutcome> = {}): MatchOutcome => ({ winner: 'PLAYER', reason: 'KNOCKOUT', rounds: L1.par.rounds, belt: BELT, ...patch });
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
    const p = recordResult(EMPTY_PROGRESS, L1, win());
    expect(recordOf(p, L1.id)).toEqual({ stars: 3, bestRounds: L1.par.rounds, bestLength: 2, lastBelt: BELT });
  });

  it('never lowers stars or worsens the bests, but always keeps the last belt', () => {
    const three = recordResult(EMPTY_PROGRESS, L1, win());
    const longer: BeltEntry[] = [...BELT, { type: 'CLONE_EGG', direction: 'RIGHT' }];
    const slow = recordResult(three, L1, win({ reason: 'TIME_LIMIT', rounds: 20, belt: longer }));
    expect(recordOf(slow, L1.id)).toEqual({ stars: 3, bestRounds: L1.par.rounds, bestLength: 2, lastBelt: longer });
    const lost = recordResult(slow, L1, loss);
    expect(recordOf(lost, L1.id)).toEqual({ stars: 3, bestRounds: L1.par.rounds, bestLength: 2, lastBelt: BELT });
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

describe('earned speed', () => {
  const L12 = levelById('C2-6')!;
  it('names the levels that unlock 2x and 4x', () => {
    expect(SPEED_UNLOCKS).toEqual({ 2: 'C1-6', 4: 'C2-6' });
    expect(L6.id).toBe(SPEED_UNLOCKS[2]);
  });

  it('is 1x on empty progress and before C1-6 is won', () => {
    expect(unlockedSpeeds(EMPTY_PROGRESS)).toBe(1);
    expect(unlockedSpeeds(wonUpTo(5))).toBe(1);
  });

  it('is 2x after C1-6 and 4x after C2-6', () => {
    expect(unlockedSpeeds(wonUpTo(6))).toBe(2);
    expect(unlockedSpeeds(recordResult(wonUpTo(11), L12, win()))).toBe(4);
    expect(unlockedSpeeds(wonUpTo(12))).toBe(4);
  });

  it('needs a win: a lost try (0 stars) on C1-6 or C2-6 unlocks nothing', () => {
    expect(unlockedSpeeds(recordResult(wonUpTo(5), L6, loss))).toBe(1);
    expect(unlockedSpeeds(recordResult(wonUpTo(6), L12, loss))).toBe(2);
  });

  it('only counts levels in the list it is given', () => {
    expect(unlockedSpeeds(wonUpTo(6), LEVELS.filter((l) => l.id !== 'C1-6'))).toBe(1);
  });

  it('newlyUnlockedSpeed reports the first win that opens a speed, once', () => {
    const before = wonUpTo(5);
    const after = recordResult(before, L6, win());
    expect(newlyUnlockedSpeed(before, after)).toBe(2);
    expect(newlyUnlockedSpeed(after, recordResult(after, L6, win()))).toBeNull();
    expect(newlyUnlockedSpeed(before, recordResult(before, L6, loss))).toBeNull();
    expect(newlyUnlockedSpeed(wonUpTo(11), wonUpTo(12))).toBe(4);
  });
});
describe('parseBelt keeps a valid own tries value (per-sticker-patience)', () => {
  it('keeps patience on a peek, so a saved belt round-trips', () => {
    const belt: BeltEntry[] = [{ type: 'PEEK_FAR', direction: 'LEFT', patience: 3 }, { type: 'BONK_HAMMER', direction: 'UP' }];
    expect(parseBelt(JSON.parse(JSON.stringify(belt)))).toEqual(belt);
  });

  it.each([0, 17, 2.5, '4', null, true])('drops an invalid patience (%s) without rejecting the belt', (patience) => {
    const parsed = parseBelt([{ type: 'PEEK_HOP', direction: 'UP', patience }, { type: 'BONK_HAMMER', direction: 'UP' }]);
    expect(parsed).toEqual([{ type: 'PEEK_HOP', direction: 'UP' }, { type: 'BONK_HAMMER', direction: 'UP' }]);
  });

  it('drops patience on a sticker that cannot have it, and old belts parse as before', () => {
    expect(parseBelt([{ type: 'BONK_HAMMER', direction: 'UP', patience: 4 }, BELT[0]])).toEqual([{ type: 'BONK_HAMMER', direction: 'UP' }, BELT[0]]);
    expect(parseBelt(BELT)).toEqual(BELT);
  });

  it('a result remembers the tries in the last belt', () => {
    const belt: BeltEntry[] = [{ type: 'PEEK_HOP', direction: 'DOWN', patience: 5 }, { type: 'BONK_HAMMER', direction: 'UP' }];
    const p = recordResult(EMPTY_PROGRESS, L1, win({ belt }));
    expect(parseProgress(serializeProgress(p)).levels['C1-1']?.lastBelt).toEqual(belt);
  });
});
