import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BeltEntry } from '../core';
import { createClock } from './clock';
import type { LessonMatch } from './lessonMatch';
import { createGameStore, SANDBOX_FACING, SANDBOX_HEADS } from './useGameStore';

const spin: BeltEntry = { type: 'PEEK_SPIN', direction: 'UP' };
const LEVEL: LessonMatch = {
  enemyBelt: [spin, spin, spin],
  enemyHead: 44,
  enemyFacing: 'UP',
  enemyPatience: 5,
  playerFacing: 'RIGHT',
  playerHead: 29,
  playerPatience: 2,
  maxRounds: 18,
};
const BELT: BeltEntry[] = [
  { type: 'PEEK_HOP', direction: 'DOWN' },
  { type: 'BONK_HAMMER', direction: 'UP' },
];
const setup = () => {
  const store = createGameStore(createClock());
  return { store, get: store.getState };
};
const enemyTypes = (s: ReturnType<ReturnType<typeof setup>['get']>) => s.sim.species.ENEMY.belt.map((b) => b.type);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('selectCampaignLevel (D79)', () => {
  it('starts the level with its own opponent, start cells, facings, patience and round limit', () => {
    const { get } = setup();
    const before = get().matchId;
    get().selectCampaignLevel(LEVEL, BELT, 'C1-2');
    const s = get();
    expect(s.opponentId).toBe('CAMPAIGN');
    expect(s.campaign).toEqual({ levelId: 'C1-2', match: LEVEL });
    expect(s.lessonName).toBeNull();
    expect(s.matchId).toBe(before + 1);
    expect(s.playback).toBe('idle');
    expect(s.editTarget).toBe('PLAYER');
    expect(s.sim.critters['P-0']?.bodyCells[0]).toBe(29);
    expect(s.sim.critters['E-0']?.bodyCells[0]).toBe(44);
    expect(s.sim.maxRounds).toBe(18);
    expect(s.patience).toEqual({ PLAYER: 8, ENEMY: 5 }); // the player's is the saved choice (default 8), the enemy's the level's
    expect(s.facing).toEqual({ PLAYER: 'RIGHT', ENEMY: 'UP' });
    expect(enemyTypes(s)).toEqual(['PEEK_SPIN', 'PEEK_SPIN', 'PEEK_SPIN']);
  });

  it('ignores an invalid level and changes nothing', () => {
    const { get } = setup();
    const before = get().matchId;
    get().selectCampaignLevel({ ...LEVEL, enemyHead: 29 }, BELT, 'C1-2');
    expect(get().opponentId).toBe('CUSTOM');
    expect(get().campaign).toBeNull();
    expect(get().matchId).toBe(before);
  });

  it('keeps the level settings through belt edits, Play and Reset', () => {
    const { get } = setup();
    get().selectCampaignLevel(LEVEL, BELT, 'C1-2');
    get().addSticker('CLONE_EGG', 'LEFT');
    expect(get().sim.species.PLAYER.belt).toHaveLength(3);
    get().play();
    vi.advanceTimersByTime(2000);
    get().reset();
    const s = get();
    expect(s.opponentId).toBe('CAMPAIGN');
    expect(s.sim.turnNumber).toBe(0);
    expect(s.sim.maxRounds).toBe(18);
    expect(s.sim.critters['P-0']?.bodyCells[0]).toBe(29);
    expect(s.patience).toEqual({ PLAYER: 8, ENEMY: 5 }); // the player's is the saved choice (default 8), the enemy's the level's
  });

  it('keeps the enemy read-only and the sandbox settings off', () => {
    const { get } = setup();
    get().selectCampaignLevel(LEVEL, BELT, 'C1-2');
    const id = get().matchId;
    get().setSpeciesBelt('ENEMY', ['BONK_HAMMER', 'BONK_HAMMER']);
    get().setFacing('PLAYER', 'DOWN');
    get().setPatience('ENEMY', 9);
    get().setEditTarget('ENEMY');
    expect(get().placeStart(0)).toBe(false);
    expect(enemyTypes(get())).toEqual(['PEEK_SPIN', 'PEEK_SPIN', 'PEEK_SPIN']);
    expect(get().facing.PLAYER).toBe('RIGHT');
    expect(get().patience.ENEMY).toBe(5);
    expect(get().matchId).toBe(id);
  });

  it('leaving for a level or the sandbox clears the campaign level, and the sandbox starts from its defaults', () => {
    const { get } = setup();
    get().selectCampaignLevel(LEVEL, BELT, 'C1-2');
    get().selectOpponent('CUSTOM');
    expect(get().opponentId).toBe('CUSTOM');
    expect(get().campaign).toBeNull();
    expect(get().facing).toEqual(SANDBOX_FACING);
    expect(get().patience).toEqual({ PLAYER: 8, ENEMY: 8 });
    expect(get().startHead).toEqual(SANDBOX_HEADS);
    get().selectCampaignLevel(LEVEL, BELT, 'C1-2');
    get().resetSandbox();
    expect(get().campaign).toBeNull();
    expect(get().sim.maxRounds).toBe(60);
  });

  it('a lesson after a campaign level clears it', () => {
    const { get } = setup();
    get().selectCampaignLevel(LEVEL, BELT, 'C1-2');
    get().selectLesson(LEVEL, BELT, 'A lesson');
    expect(get().opponentId).toBe('LESSON');
    expect(get().campaign).toBeNull();
  });
});
