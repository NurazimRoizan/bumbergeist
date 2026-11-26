import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BeltEntry } from '../core';
import { createClock } from './clock';
import type { KeyValueStore } from './keyValueStorage';
import type { LessonMatch } from './lessonMatch';
import { PATIENCE_STORAGE_KEY, createPatienceStorage } from './patiencePreference';
import { createGameStore } from './useGameStore';

/** The player's saved patience (peek-from-head requirement 3): settable in the sandbox, levels and puzzles, never in lessons. */
const spin: BeltEntry = { type: 'PEEK_SPIN', direction: 'UP' };
const MATCH: LessonMatch = {
  enemyBelt: [spin, spin, spin],
  enemyHead: 44,
  enemyFacing: 'UP',
  enemyPatience: 5,
  playerFacing: 'RIGHT',
  playerHead: 29,
  playerPatience: 2, // old data; levels and puzzles ignore it, lessons use it
  maxRounds: 18,
};
const BELT: BeltEntry[] = [
  { type: 'PEEK_HOP', direction: 'DOWN' },
  { type: 'BONK_HAMMER', direction: 'UP' },
];

const memory = (initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } => {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
};

const setup = (disk = memory()) => {
  const store = createGameStore(createClock(), createPatienceStorage(disk));
  return { store, disk, get: store.getState };
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('player patience in a campaign level', () => {
  it('is settable, restarts the match and is saved', () => {
    const { get, disk } = setup();
    get().selectCampaignLevel(MATCH, BELT, 'C1-2');
    const id = get().matchId;
    get().setPatience('PLAYER', 3);
    expect(get().matchId).toBe(id + 1);
    expect(get().patience).toEqual({ PLAYER: 3, ENEMY: 5 });
    expect(get().sim.species.PLAYER.maxPeekMisses).toBe(3);
    expect(disk.data[PATIENCE_STORAGE_KEY]).toBe('3');
  });

  it('uses the saved choice instead of the level patience, and keeps the level enemy patience', () => {
    const { get } = setup(memory({ [PATIENCE_STORAGE_KEY]: '12' }));
    get().selectCampaignLevel(MATCH, BELT, 'C1-2');
    expect(get().patience).toEqual({ PLAYER: 12, ENEMY: 5 });
    expect(get().campaign?.match).toBe(MATCH);
  });

  it('ignores a number outside 1 to 16', () => {
    const { get, disk } = setup();
    get().selectCampaignLevel(MATCH, BELT, 'C1-2');
    const id = get().matchId;
    for (const bad of [0, 17, 2.5, Number.NaN]) get().setPatience('PLAYER', bad);
    expect(get().matchId).toBe(id);
    expect(disk.data[PATIENCE_STORAGE_KEY]).toBeUndefined();
  });

  it('does not let the enemy patience change', () => {
    const { get, disk } = setup();
    get().selectCampaignLevel(MATCH, BELT, 'C1-2');
    const id = get().matchId;
    get().setPatience('ENEMY', 9);
    expect(get().matchId).toBe(id);
    expect(get().patience.ENEMY).toBe(5);
    expect(disk.data[PATIENCE_STORAGE_KEY]).toBeUndefined();
  });

  it('keeps the choice through Reset and belt edits', () => {
    const { get } = setup();
    get().selectCampaignLevel(MATCH, BELT, 'C1-2');
    get().setPatience('PLAYER', 4);
    get().addSticker('CLONE_EGG', 'LEFT');
    get().reset();
    expect(get().patience).toEqual({ PLAYER: 4, ENEMY: 5 });
  });
});

describe('player patience in a daily puzzle', () => {
  const RULES = { maxLength: 4 };

  it('is settable, saved, and applied to the match', () => {
    const { get, disk } = setup();
    get().selectDailyPuzzle(MATCH, BELT, 'D-001', RULES);
    expect(get().opponentId).toBe('DAILY');
    get().setPatience('PLAYER', 6);
    expect(get().patience).toEqual({ PLAYER: 6, ENEMY: 5 });
    expect(disk.data[PATIENCE_STORAGE_KEY]).toBe('6');
    expect(get().daily?.puzzleId).toBe('D-001');
  });

  it('starts with the saved choice, not the puzzle data, and does not change the enemy', () => {
    const { get } = setup(memory({ [PATIENCE_STORAGE_KEY]: '1' }));
    get().selectDailyPuzzle(MATCH, BELT, 'D-001', RULES);
    expect(get().patience).toEqual({ PLAYER: 1, ENEMY: 5 });
    get().setPatience('ENEMY', 2);
    expect(get().patience.ENEMY).toBe(5);
  });
});

describe('player patience in a tutorial lesson', () => {
  it('is not settable, not saved, and the lesson keeps its own patience', () => {
    const { get, disk } = setup(memory({ [PATIENCE_STORAGE_KEY]: '12' }));
    get().selectLesson(MATCH, BELT, 'A lesson');
    expect(get().patience).toEqual({ PLAYER: 2, ENEMY: 5 }); // the saved 12 is not read
    const id = get().matchId;
    get().setPatience('PLAYER', 9);
    get().setPatience('ENEMY', 9);
    expect(get().matchId).toBe(id);
    expect(get().patience).toEqual({ PLAYER: 2, ENEMY: 5 });
    expect(disk.data[PATIENCE_STORAGE_KEY]).toBe('12'); // not written either
  });
});

describe('the saved choice across matches', () => {
  it('is applied to the next level, the next puzzle and the sandbox, but not to a lesson', () => {
    const { get } = setup();
    get().selectCampaignLevel(MATCH, BELT, 'C1-2');
    get().setPatience('PLAYER', 5);
    get().selectCampaignLevel(MATCH, BELT, 'C1-3');
    expect(get().patience.PLAYER).toBe(5);
    get().selectDailyPuzzle(MATCH, BELT, 'D-002', {});
    expect(get().patience.PLAYER).toBe(5);
    get().selectOpponent('CUSTOM');
    expect(get().patience).toEqual({ PLAYER: 5, ENEMY: 8 });
    get().selectLesson(MATCH, BELT, 'A lesson');
    expect(get().patience.PLAYER).toBe(2);
  });

  it('is read again on a new store (the next visit)', () => {
    const first = setup();
    first.get().selectCampaignLevel(MATCH, BELT, 'C1-2');
    first.get().setPatience('PLAYER', 14);
    const next = setup(first.disk);
    expect(next.get().patience.PLAYER).toBe(14);
    expect(next.get().sim.species.PLAYER.maxPeekMisses).toBe(14);
    next.get().selectCampaignLevel(MATCH, BELT, 'C1-2');
    expect(next.get().patience.PLAYER).toBe(14);
  });

  it('the sandbox sets both, saves only the player, and Start over keeps the player choice', () => {
    const { get, disk } = setup();
    get().selectOpponent('CUSTOM');
    get().setPatience('ENEMY', 3);
    expect(disk.data[PATIENCE_STORAGE_KEY]).toBeUndefined();
    get().setPatience('PLAYER', 10);
    expect(disk.data[PATIENCE_STORAGE_KEY]).toBe('10');
    get().resetSandbox();
    expect(get().patience).toEqual({ PLAYER: 10, ENEMY: 8 });
  });

  it('an undo that sets the earlier number saves it again', () => {
    const { get, disk } = setup();
    get().selectCampaignLevel(MATCH, BELT, 'C1-2');
    get().setPatience('PLAYER', 3);
    get().setPatience('PLAYER', 8);
    expect(disk.data[PATIENCE_STORAGE_KEY]).toBe('8');
  });

  it('follows a Reset saved data: a cleared key means the default again', () => {
    const { get, disk } = setup();
    get().selectCampaignLevel(MATCH, BELT, 'C1-2');
    get().setPatience('PLAYER', 3);
    delete disk.data[PATIENCE_STORAGE_KEY];
    get().selectCampaignLevel(MATCH, BELT, 'C1-2');
    expect(get().patience.PLAYER).toBe(8);
  });
});
