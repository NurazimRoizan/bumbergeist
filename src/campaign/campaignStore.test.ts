import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BeltEntry } from '../core';
import { createClock } from '../store/clock';
import { createGameStore } from '../store/useGameStore';
import { beltForLevel, createCampaignStore, keepMaxSpeedInSync } from './campaignStore';
import { LEVELS, levelById } from './levels';
import { EMPTY_PROGRESS, recordResult, withLastBelt } from './progress';
import { PROGRESS_STORAGE_KEY, createProgressStorage } from './progressStorage';

const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

const make = (seed?: (typeof EMPTY_PROGRESS)) => {
  const game = createGameStore(createClock());
  const store = memory();
  const storage = createProgressStorage(store);
  if (seed) storage.save(seed);
  const campaign = createCampaignStore({ game, storage });
  const stop = campaign.getState().attach();
  return { game, campaign, storage, store, stop };
};
type Rig = ReturnType<typeof make>;

/** Steps the match on the board to its end. */
const playOut = (rig: Rig): void => {
  for (let i = 0; i < 6000 && rig.game.getState().playback !== 'finished'; i++) rig.game.getState().step();
};
const beltKey = (belt: readonly BeltEntry[]) => belt.map((e) => `${e.type}:${e.direction}`).join(',');
const boardBelt = (rig: Rig) => beltKey(rig.game.getState().sim.species.PLAYER.belt);

const L1 = LEVELS[0]!;
const L2 = LEVELS[1]!;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('campaign store', () => {
  it('starts level 1 with its start belt; a locked level does not start', () => {
    const rig = make();
    expect(rig.campaign.getState().startLevel(L2.id)).toBe(false);
    expect(rig.game.getState().opponentId).toBe('CUSTOM');
    expect(rig.campaign.getState().startLevel(L1.id)).toBe(true);
    expect(rig.game.getState().opponentId).toBe('CAMPAIGN');
    expect(rig.game.getState().campaign?.levelId).toBe(L1.id);
    expect(boardBelt(rig)).toBe(beltKey(L1.startBelt));
    expect(rig.campaign.getState().activeLevelId).toBe(L1.id);
    expect(rig.campaign.getState().startLevel('nope')).toBe(false);
    rig.stop();
  });

  it('records a win once, with stars and the next level, and saves it', () => {
    const rig = make();
    rig.campaign.getState().startLevel(L1.id);
    rig.game.getState().setPlayerBelt(L1.solution);
    playOut(rig);
    const result = rig.campaign.getState().lastResult;
    expect(result).toMatchObject({ levelId: L1.id, stars: 3, previousStars: 0, nextLevelId: L2.id, lossStreak: 0 });
    expect(result?.outcome).toMatchObject({ winner: 'PLAYER', reason: 'KNOCKOUT', rounds: L1.par.rounds });
    expect(rig.campaign.getState().progress.levels[L1.id]?.stars).toBe(3);
    expect(createProgressStorage(rig.store).load().levels[L1.id]?.stars).toBe(3);
    expect(rig.store.data.has(PROGRESS_STORAGE_KEY)).toBe(true);
    // Stepping a finished match again records nothing new.
    const saved = rig.store.data.get(PROGRESS_STORAGE_KEY);
    rig.game.getState().step();
    expect(rig.store.data.get(PROGRESS_STORAGE_KEY)).toBe(saved);
    rig.stop();
  });

  it('a loss records 0 stars, keeps the belt, counts losses in a row, and Try again replays the same belt', () => {
    const rig = make();
    rig.campaign.getState().startLevel(L2.id); // locked
    rig.campaign.getState().startLevel(L1.id);
    const losing: BeltEntry[] = [{ type: 'PEEK_HOP', direction: 'UP' }, { type: 'BONK_HAMMER', direction: 'UP' }];
    rig.game.getState().setPlayerBelt(losing);
    playOut(rig);
    expect(rig.game.getState().sim.winner).not.toBe('PLAYER');
    expect(rig.campaign.getState().lastResult).toMatchObject({ stars: 0, nextLevelId: null, lossStreak: 1 });
    expect(rig.campaign.getState().progress.levels[L1.id]?.lastBelt).toEqual(losing);
    expect(rig.campaign.getState().retry()).toBe(true);
    expect(rig.game.getState().sim.turnNumber).toBe(0);
    expect(boardBelt(rig)).toBe(beltKey(losing));
    expect(rig.campaign.getState().lastResult).toBeNull();
    playOut(rig);
    expect(rig.campaign.getState().lastResult?.lossStreak).toBe(2);
    rig.stop();
  });

  it('next() starts the following level only after a win', () => {
    const rig = make();
    rig.campaign.getState().startLevel(L1.id);
    expect(rig.campaign.getState().next()).toBe(false);
    rig.game.getState().setPlayerBelt(L1.solution);
    playOut(rig);
    expect(rig.campaign.getState().next()).toBe(true);
    expect(rig.game.getState().campaign?.levelId).toBe(L2.id);
    expect(boardBelt(rig)).toBe(beltKey(L2.startBelt));
    rig.stop();
  });

  it('starts a level with the last belt used there', () => {
    const last: BeltEntry[] = [{ type: 'CLONE_EGG', direction: 'LEFT' }, { type: 'BONK_HAMMER', direction: 'UP' }];
    const rig = make(withLastBelt(EMPTY_PROGRESS, L1.id, last));
    rig.campaign.getState().startLevel(L1.id);
    expect(boardBelt(rig)).toBe(beltKey(last));
    rig.stop();
  });

  it('remembers a belt edit right away, so coming back starts from it (requirement 7.6)', () => {
    const rig = make();
    rig.campaign.getState().startLevel(L1.id);
    const edited: BeltEntry[] = [{ type: 'CLONE_EGG', direction: 'UP' }, { type: 'BONK_HAMMER', direction: 'UP' }];
    rig.game.getState().setPlayerBelt(edited);
    expect(createProgressStorage(rig.store).load().levels[L1.id]?.lastBelt).toEqual(edited);
    rig.game.getState().selectOpponent('CUSTOM');
    rig.campaign.getState().startLevel(L1.id);
    expect(boardBelt(rig)).toBe(beltKey(edited));
    // Starting the level itself is not an edit: nothing is written for a level never touched.
    const fresh = make();
    fresh.campaign.getState().startLevel(L1.id);
    expect(fresh.store.data.has(PROGRESS_STORAGE_KEY)).toBe(false);
    fresh.stop();
    rig.stop();
  });
  it('falls back to the start belt when the saved belt uses a sticker that is not usable there', () => {
    const c51 = levelById('C5-1')!;
    const withEgg: BeltEntry[] = [{ type: 'CLONE_EGG', direction: 'LEFT' }, { type: 'BONK_HAMMER', direction: 'UP' }];
    expect(beltForLevel(withLastBelt(EMPTY_PROGRESS, c51.id, withEgg), c51)).toEqual(c51.startBelt);
  });

  it('records nothing for the sandbox or lessons, and leaving drops the active level', () => {
    const rig = make();
    rig.game.getState().selectOpponent('CUSTOM');
    playOut(rig);
    expect(rig.campaign.getState().lastResult).toBeNull();
    expect(rig.store.data.has(PROGRESS_STORAGE_KEY)).toBe(false);
    rig.campaign.getState().startLevel(L1.id);
    rig.game.getState().selectOpponent('CUSTOM');
    expect(rig.campaign.getState().activeLevelId).toBeNull();
    rig.stop();
  });

  it('reset() forgets progress in memory without saving (Reset saved data clears the key itself)', () => {
    const seed = recordResult(EMPTY_PROGRESS, L1, { winner: 'PLAYER', reason: 'KNOCKOUT', rounds: L1.par.rounds, belt: L1.solution });
    const rig = make(seed);
    expect(rig.campaign.getState().progress.levels[L1.id]?.stars).toBe(3);
    const saved = rig.store.data.get(PROGRESS_STORAGE_KEY);
    rig.campaign.getState().reset();
    expect(rig.campaign.getState().progress).toEqual(EMPTY_PROGRESS);
    expect(rig.campaign.getState().activeLevelId).toBeNull();
    expect(rig.store.data.get(PROGRESS_STORAGE_KEY)).toBe(saved);
    rig.stop();
  });

  it('a won level unlocks its sticker and says so once', () => {
    const before = LEVELS.slice(0, 5).reduce(
      (p, level) => recordResult(p, level, { winner: 'PLAYER', reason: 'KNOCKOUT', rounds: 1, belt: level.solution }),
      EMPTY_PROGRESS,
    );
    const rig = make(before);
    const l6 = LEVELS[5]!;
    rig.campaign.getState().startLevel(l6.id);
    rig.game.getState().setPlayerBelt(l6.solution);
    playOut(rig);
    expect(rig.campaign.getState().lastResult?.newStickers).toEqual(['SHELL_HIDE']);
    expect(rig.campaign.getState().lastResult?.unlockedSpeed).toBe(2); // C1-6 also opens 2x
    rig.campaign.getState().retry();
    rig.game.getState().setPlayerBelt(l6.solution);
    playOut(rig);
    expect(rig.campaign.getState().lastResult?.newStickers).toEqual([]);
    expect(rig.campaign.getState().lastResult?.unlockedSpeed).toBeNull();
    rig.stop();
  });
});

describe('keepMaxSpeedInSync', () => {
  const winUpTo = (n: number) =>
    LEVELS.slice(0, n).reduce((p, level) => recordResult(p, level, { winner: 'PLAYER', reason: 'KNOCKOUT', rounds: 1, belt: level.solution }), EMPTY_PROGRESS);

  it('sets the top speed from saved progress at once, without the campaign screen', () => {
    const rig = make(winUpTo(6));
    keepMaxSpeedInSync(rig.campaign, rig.game);
    expect(rig.game.getState().maxSpeed).toBe(2);
    rig.stop();
  });

  it('stays at 1x for a new player, and follows a win', () => {
    const rig = make(winUpTo(5));
    const stopSync = keepMaxSpeedInSync(rig.campaign, rig.game);
    expect(rig.game.getState().maxSpeed).toBe(1);
    const l6 = LEVELS[5]!;
    rig.campaign.getState().startLevel(l6.id);
    rig.game.getState().setPlayerBelt(l6.solution);
    playOut(rig);
    expect(rig.game.getState().maxSpeed).toBe(2);
    stopSync();
    rig.stop();
  });

  it('Reset saved data (campaign reset) locks the speed again and drops the current speed', () => {
    const rig = make(winUpTo(6));
    keepMaxSpeedInSync(rig.campaign, rig.game);
    rig.game.getState().cycleSpeed();
    expect(rig.game.getState().speed).toBe(2);
    rig.campaign.getState().reset();
    expect(rig.game.getState().maxSpeed).toBe(1);
    expect(rig.game.getState().speed).toBe(1);
    rig.stop();
  });
});