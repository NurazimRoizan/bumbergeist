import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STICKER_TYPES } from '../core';
import type { BeltEntry } from '../core';
import { createClock } from '../store/clock';
import { createGameStore } from '../store/useGameStore';
import { createDailyStore } from './dailyStore';
import { DAILY_STORAGE_KEY, createDailyStorage } from './dailyStorage';
import { START_DATE, addDays, dateKey, dayNumber } from './dates';
import type { LocalDate } from './dates';
import { parsePoolJson } from './generator/load';
import poolText from './pool.json?raw';
import { puzzleForDay } from './pool';
import { resolveRules } from './puzzle';

/**
 * The daily store on the real game store, with a fake device date and an in-memory storage (task 4.1). Tests move
 * the fake date with `rig.setDate(n)` (n days after START_DATE).
 */

const pool = parsePoolJson(poolText);

const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

const make = (day = 0, store = memory()) => {
  const game = createGameStore(createClock());
  let date: LocalDate = addDays(START_DATE, day);
  const watchers: Array<(d: LocalDate) => void> = [];
  const clock = {
    today: () => date,
    watch: (cb: (d: LocalDate) => void) => {
      watchers.push(cb);
      return () => void watchers.splice(watchers.indexOf(cb), 1);
    },
  };
  const daily = createDailyStore({ game, storage: createDailyStorage(store), clock, pool });
  const stop = daily.getState().attach();
  const setDate = (n: number): void => {
    date = addDays(START_DATE, n);
    watchers.forEach((w) => w(date)); // what the midnight timer does
  };
  return { game, daily, store, stop, setDate };
};
type Rig = ReturnType<typeof make>;

const playOut = (rig: Rig): void => {
  for (let i = 0; i < 6000 && rig.game.getState().playback !== 'finished'; i++) rig.game.getState().step();
};
const beltKey = (belt: readonly BeltEntry[]) => belt.map((e) => `${e.type}:${e.direction}`).join(',');
const boardBelt = (rig: Rig) => beltKey(rig.game.getState().sim.species.PLAYER.belt);
const saved = (rig: Rig) => JSON.parse(rig.store.data.get(DAILY_STORAGE_KEY) ?? 'null') as Record<string, unknown> | null;
const puzzleOf = (rig: Rig) => rig.daily.getState().puzzle!;

/** Plays today's puzzle with its stored solution and returns the result. */
const winToday = (rig: Rig) => {
  expect(rig.daily.getState().start()).toBe(true);
  rig.game.getState().setPlayerBelt(puzzleOf(rig).solution);
  playOut(rig);
  return rig.daily.getState().lastResult;
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('daily store: today and starting', () => {
  it('knows today\'s puzzle, from the date alone', () => {
    const rig = make(5);
    expect(rig.daily.getState().puzzle).toBe(puzzleForDay(pool, dayNumber(addDays(START_DATE, 5))));
    expect(rig.daily.getState()).toMatchObject({ status: 'new', streak: 0, lastResult: null });
    rig.stop();
  });

  it('starts the puzzle as its own opponent kind, with the start belt, the match, the rules and the belt limit', () => {
    const rig = make(2);
    const puzzle = puzzleOf(rig);
    expect(rig.daily.getState().start()).toBe(true);
    const g = rig.game.getState();
    expect(g.opponentId).toBe('DAILY');
    expect(g.campaign).toBeNull();
    expect(g.daily).toEqual({ puzzleId: puzzle.id, match: puzzle.match, rules: puzzle.rules });
    expect(g.beltLimit).toBe(puzzle.rules.maxLength ?? null);
    expect(boardBelt(rig)).toBe(beltKey(puzzle.startBelt));
    rig.stop();
  });

  it('leaving for another kind of match clears the rules and the belt limit', () => {
    const rig = make(0);
    rig.daily.getState().start();
    rig.game.getState().selectOpponent('CUSTOM');
    expect(rig.game.getState()).toMatchObject({ opponentId: 'CUSTOM', daily: null, beltLimit: null });
    expect(rig.daily.getState().lastResult).toBeNull();
    rig.stop();
  });
});

describe('daily rules in the game store', () => {
  it('refuses a belt longer than the puzzle\'s limit and a sticker that is not allowed', () => {
    const limited = pool.findIndex((p) => p.rules.maxLength !== undefined && p.rules.maxLength < 6 && p.startBelt.length === p.rules.maxLength);
    expect(limited, 'a pool puzzle with a full limited belt').toBeGreaterThanOrEqual(0);
    const rig = make(limited);
    rig.daily.getState().start();
    const before = boardBelt(rig);
    const id = rig.game.getState().matchId;
    rig.game.getState().addSticker('PEEK_HOP');
    expect(boardBelt(rig)).toBe(before);
    expect(rig.game.getState().matchId).toBe(id);
    rig.stop();

    const restricted = pool.findIndex((p) => {
      const { allowed, maxLength } = resolveRules(p.rules);
      return allowed.length < STICKER_TYPES.length && p.startBelt.length < maxLength;
    });
    expect(restricted, 'a pool puzzle with a toolbox and room on the belt').toBeGreaterThanOrEqual(0);
    const rig2 = make(restricted);
    rig2.daily.getState().start();
    const { allowed } = resolveRules(puzzleOf(rig2).rules);
    const banned = STICKER_TYPES.find((t) => !allowed.includes(t))!;
    const before2 = boardBelt(rig2);
    rig2.game.getState().addSticker(banned);
    expect(boardBelt(rig2)).toBe(before2);
    rig2.game.getState().addSticker(allowed[0]!);
    expect(boardBelt(rig2)).not.toBe(before2);
    rig2.stop();
  });

  it('does not start a puzzle whose start belt breaks its own rules', () => {
    const game = createGameStore(createClock());
    const p = pool[0]!;
    game.getState().selectDailyPuzzle(p.match, p.startBelt, p.id, { maxLength: 2, allowed: [] });
    expect(game.getState().opponentId).toBe('CUSTOM');
  });

  it('leaves the other kinds of match unlimited', () => {
    const game = createGameStore(createClock());
    for (let i = 0; i < 6; i++) game.getState().addSticker('PEEK_HOP');
    expect(game.getState().sim.species.PLAYER.belt.length).toBeGreaterThanOrEqual(6);
    expect(game.getState().beltLimit).toBeNull();
  });
});

describe('daily store: playing', () => {
  it('records a first win with stars and the streak, once, and saves it', () => {
    const rig = make(0);
    const result = winToday(rig);
    expect(result).toMatchObject({ puzzleId: puzzleOf(rig).id, won: true, stars: 3, firstWin: true, streak: 1 });
    expect(rig.daily.getState()).toMatchObject({ status: 'won', streak: 1 });
    const s = saved(rig);
    expect(s).toMatchObject({ version: 1, streak: 1, bestStreak: 1, lastSeenDate: dateKey(START_DATE) });
    expect(s?.history).toHaveLength(1);
    expect(s?.today).toMatchObject({ date: dateKey(START_DATE), won: true, attempts: 0 });
    rig.stop();
  });

  it('a second win on the same day gives stars again but does not change the streak or the history', () => {
    const rig = make(0);
    winToday(rig);
    expect(rig.daily.getState().retry()).toBe(true);
    rig.game.getState().setPlayerBelt(puzzleOf(rig).solution);
    playOut(rig);
    expect(rig.daily.getState().lastResult).toMatchObject({ won: true, firstWin: false, streak: 1 });
    expect(rig.daily.getState().saved.history).toHaveLength(1);
    rig.stop();
  });

  it('a lost match counts an attempt, is not a win, and the streak stays', () => {
    const rig = make(0);
    rig.daily.getState().start();
    rig.game.getState().setPlayerBelt(puzzleOf(rig).startBelt); // the start belt always loses
    playOut(rig);
    expect(rig.daily.getState().lastResult).toMatchObject({ won: false, stars: 0, firstWin: false });
    expect(rig.daily.getState()).toMatchObject({ status: 'tried', streak: 0 });
    expect(rig.daily.getState().saved.today).toMatchObject({ attempts: 1, won: false });
    expect(rig.daily.getState().saved.history).toHaveLength(0);
    rig.stop();
  });

  it('counts a finished match once, even when the store notifies again', () => {
    const rig = make(0);
    winToday(rig);
    const first = rig.daily.getState().saved;
    rig.game.getState().setSpeciesBelt('PLAYER', puzzleOf(rig).solution); // a new match, not finished
    rig.game.getState().stopClock();
    expect(rig.daily.getState().saved.history).toEqual(first.history);
    rig.stop();
  });

  it('remembers the belt: a lost try, and an edit before playing', () => {
    const rig = make(0);
    const puzzle = puzzleOf(rig);
    rig.daily.getState().start();
    rig.game.getState().setPlayerBelt(puzzle.solution);
    expect(saved(rig)?.today).toMatchObject({ belt: puzzle.solution.map((e) => ({ type: e.type, direction: e.direction })) });
    rig.game.getState().selectOpponent('CUSTOM'); // leave
    rig.daily.getState().start();
    expect(boardBelt(rig)).toBe(beltKey(puzzle.solution));
    rig.stop();
  });

  it('retry fails when no daily puzzle is on the board', () => {
    const rig = make(0);
    expect(rig.daily.getState().retry()).toBe(false);
    rig.stop();
  });
});

describe('daily store: the date', () => {
  it('a new day gives a new puzzle and a clean attempt, and keeps yesterday\'s streak', () => {
    const rig = make(0);
    winToday(rig);
    rig.game.getState().selectOpponent('CUSTOM');
    rig.setDate(1);
    expect(rig.daily.getState().puzzle).toBe(pool[1]);
    expect(rig.daily.getState()).toMatchObject({ status: 'new', streak: 1, lastResult: null });
    expect(rig.daily.getState().saved.today).toBeNull();
    expect(winToday(rig)).toMatchObject({ firstWin: true, streak: 2 });
    expect(saved(rig)).toMatchObject({ streak: 2, bestStreak: 2, lastSeenDate: dateKey(addDays(START_DATE, 1)) });
    rig.stop();
  });

  it('a start belt remembered yesterday is not used today', () => {
    const rig = make(0);
    rig.daily.getState().start();
    rig.game.getState().setPlayerBelt(puzzleOf(rig).solution);
    rig.setDate(1);
    rig.daily.getState().start();
    expect(boardBelt(rig)).toBe(beltKey(puzzleOf(rig).startBelt));
    rig.stop();
  });

  it('two missed days end the streak (the single-day grace is covered in streak.test.ts)', () => {
    const rig = make(0);
    winToday(rig);
    rig.game.getState().selectOpponent('CUSTOM');
    rig.setDate(3);
    expect(rig.daily.getState().streak).toBe(0);
    rig.stop();
  });

  it('a clock moved back changes nothing', () => {
    const rig = make(4);
    const puzzle = puzzleOf(rig);
    rig.setDate(2);
    expect(rig.daily.getState().puzzle).toBe(puzzle);
    expect(dateKey(rig.daily.getState().today)).toBe(dateKey(addDays(START_DATE, 4)));
    rig.stop();
  });

  it('a puzzle that ends after midnight does not count for the new day', () => {
    const rig = make(0);
    rig.daily.getState().start();
    rig.game.getState().setPlayerBelt(puzzleOf(rig).solution);
    rig.setDate(1);
    playOut(rig);
    expect(rig.daily.getState().lastResult).toBeNull();
    expect(rig.daily.getState().saved.history).toHaveLength(0);
    expect(rig.daily.getState().status).toBe('new');
    rig.stop();
  });

  it('opening the app again the same day shows "won", and the next day clean', () => {
    const first = make(0);
    winToday(first);
    first.stop();
    const again = make(0, first.store);
    expect(again.daily.getState()).toMatchObject({ status: 'won', streak: 1 });
    again.stop();
    const tomorrow = make(1, first.store);
    expect(tomorrow.daily.getState()).toMatchObject({ status: 'new', streak: 1 });
    tomorrow.stop();
  });

  it('a corrupt save starts clean', () => {
    const store = memory();
    store.setItem(DAILY_STORAGE_KEY, '{nope');
    const rig = make(0, store);
    expect(rig.daily.getState()).toMatchObject({ status: 'new', streak: 0 });
    rig.stop();
  });
});

describe('daily store: reset', () => {
  it('forgets the streak and today\'s attempt in memory, and does not write', () => {
    const rig = make(0);
    winToday(rig);
    const written = rig.store.data.get(DAILY_STORAGE_KEY);
    rig.daily.getState().reset();
    expect(rig.daily.getState()).toMatchObject({ status: 'new', streak: 0, lastResult: null });
    expect(rig.daily.getState().saved.history).toHaveLength(0);
    expect(rig.store.data.get(DAILY_STORAGE_KEY)).toBe(written);
    rig.stop();
  });
});

describe('every committed puzzle through the real stores (task 4.3)', () => {
  it('wins its stored solution from the store actions with 3 stars, one day after another, and the streak counts the days', () => {
    const rig = make(0);
    for (let day = 0; day < pool.length; day++) {
      rig.setDate(day);
      rig.game.getState().selectOpponent('CUSTOM');
      const result = winToday(rig);
      expect(result, pool[day]!.id).toMatchObject({ won: true, stars: 3, firstWin: true, streak: day + 1 });
    }
    expect(rig.daily.getState().saved.bestStreak).toBe(pool.length);
    rig.stop();
  }, 60_000); // plays every day of the pool (162 now, 406 later)
});
