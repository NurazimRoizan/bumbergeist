import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BeltEntry, StartFacing } from '../core';
import { trackLastLevel } from '../ui/shell/lastLevel';
import { createClock } from './clock';
import type { LessonMatch } from './lessonMatch';
import { createGameStore, DEFAULT_PLAYER_BELT } from './useGameStore';

const spin: BeltEntry = { type: 'PEEK_SPIN', direction: 'UP' };
const LESSON: LessonMatch = {
  enemyBelt: [spin, spin, spin],
  enemyHead: 33,
  enemyFacing: 'DOWN',
  enemyPatience: 6,
  playerFacing: 'LEFT',
  playerHead: null,
  playerPatience: 3,
  maxRounds: 12,
};
const START: BeltEntry[] = [
  { type: 'PEEK_HOP', direction: 'RIGHT' },
  { type: 'BONK_HAMMER', direction: 'UP' },
];

const setup = () => {
  const store = createGameStore(createClock());
  return { store, get: store.getState };
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('selectLesson (D63)', () => {
  it('starts the lesson match with its own opponent, start cell, patience and round limit', () => {
    const { get } = setup();
    const before = get().matchId;
    get().selectLesson(LESSON, START, 'Spot and bonk');
    const s = get();
    expect(s.opponentId).toBe('LESSON');
    expect(s.lessonName).toBe('Spot and bonk');
    expect(s.matchId).toBe(before + 1);
    expect(s.playback).toBe('idle');
    expect(s.published).toBeNull();
    expect(s.editTarget).toBe('PLAYER');
    expect(s.sim.species.PLAYER.belt.map((b) => [b.type, b.direction])).toEqual([['PEEK_HOP', 'RIGHT'], ['BONK_HAMMER', 'UP']]);
    expect(s.sim.species.ENEMY.belt.map((b) => b.type)).toEqual(['PEEK_SPIN', 'PEEK_SPIN', 'PEEK_SPIN']);
    expect(s.sim.critters['E-0']?.bodyCells[0]).toBe(33);
    expect(s.sim.maxRounds).toBe(12);
    expect(s.patience).toEqual({ PLAYER: 3, ENEMY: 6 });
    expect(s.facing.ENEMY).toBe('DOWN' satisfies StartFacing);
  });

  it('ignores an invalid lesson and changes nothing', () => {
    const { get } = setup();
    const before = get();
    get().selectLesson({ ...LESSON, enemyBelt: [spin] }, START, 'Broken');
    expect(get().opponentId).toBe('L1');
    expect(get().matchId).toBe(before.matchId);
    get().selectLesson(LESSON, [START[0]!], 'Broken too');
    expect(get().opponentId).toBe('L1');
  });

  it('stops a running match', () => {
    const { get } = setup();
    get().play();
    expect(vi.getTimerCount()).toBe(1);
    get().selectLesson(LESSON, START, 'Spot and bonk');
    expect(vi.getTimerCount()).toBe(0);
    expect(get().playback).toBe('idle');
  });

  it('keeps the lesson settings through belt edits and resets', () => {
    const { get } = setup();
    get().selectLesson(LESSON, START, 'Spot and bonk');
    const check = (): void => {
      const s = get();
      expect(s.opponentId).toBe('LESSON');
      expect(s.sim.maxRounds).toBe(12);
      expect(s.sim.critters['E-0']?.bodyCells[0]).toBe(33);
      expect(s.sim.species.ENEMY.belt).toHaveLength(3);
      expect(s.sim.species.PLAYER.maxPeekMisses).toBe(3);
      expect(s.sim.species.ENEMY.maxPeekMisses).toBe(6);
    };
    get().addSticker('CLONE_EGG');
    check();
    expect(get().sim.species.PLAYER.belt).toHaveLength(3);
    get().setPlayerBelt([{ type: 'PEEK_HOP', direction: 'DOWN' }, { type: 'BONK_HAMMER', direction: 'UP' }]);
    check();
    get().step();
    get().reset();
    check();
    expect(get().sim.turnNumber).toBe(0);
  });

  it('leaves the sandbox-only actions alone', () => {
    const { get } = setup();
    get().selectLesson(LESSON, START, 'Spot and bonk');
    const id = get().matchId;
    get().setSpeciesBelt('ENEMY', [spin, spin]);
    get().setFacing('ENEMY', 'UP');
    get().setPatience('PLAYER', 9);
    get().setEditTarget('ENEMY');
    expect(get().placeStart(0)).toBe(false);
    expect(get().matchId).toBe(id);
    expect(get().editTarget).toBe('PLAYER');
    expect(get().sim.species.ENEMY.belt).toHaveLength(3);
  });

  it('selectOpponent leaves the lesson for a level with the preset layout', () => {
    const { get } = setup();
    get().selectLesson(LESSON, START, 'Spot and bonk');
    get().selectOpponent('L1');
    const s = get();
    expect(s.opponentId).toBe('L1');
    expect(s.lessonName).toBeNull();
    expect(s.sim.maxRounds).toBe(60);
    expect(s.sim.species.ENEMY.belt.map((b) => b.type)).toEqual(['PEEK_HOP', 'SHELL_HIDE', 'CLONE_EGG']);
    expect(s.sim.species.PLAYER.maxPeekMisses).toBe(8);
    expect(s.startHead).toEqual({ PLAYER: null, ENEMY: null });
  });

  it('selectOpponent("CUSTOM") after a lesson starts from the sandbox defaults, not the lesson\'s start cell', () => {
    const { get } = setup();
    get().selectLesson(LESSON, START, 'Spot and bonk');
    get().selectOpponent('CUSTOM');
    const s = get();
    expect(s.opponentId).toBe('CUSTOM');
    expect(s.startHead).toEqual({ PLAYER: null, ENEMY: null });
    expect(s.facing).toEqual({ PLAYER: 'LEFT', ENEMY: 'LEFT' });
    expect(s.patience).toEqual({ PLAYER: 8, ENEMY: 8 });
    expect(s.sim.maxRounds).toBe(60);
  });

  it('keeps the player\'s own belt when going back to a level', () => {
    const { get } = setup();
    expect(get().sim.species.PLAYER.belt.map((b) => b.type)).toEqual(DEFAULT_PLAYER_BELT.map((b) => b.type));
    get().selectLesson(LESSON, START, 'Spot and bonk');
    get().selectOpponent('L2');
    expect(get().sim.species.PLAYER.belt.map((b) => b.type)).toEqual(['PEEK_HOP', 'BONK_HAMMER']);
  });
});

describe('the remembered level ignores lessons (D53, D63)', () => {
  it('does not save a lesson as the last level', () => {
    const { store, get } = setup();
    const saved: (string | null)[] = [];
    const settings = {
      getState: () => ({ lastLevel: null, setLastLevel: (level: 'L1' | 'L2' | 'L3' | 'L4' | null) => void saved.push(level) }),
    };
    const stop = trackLastLevel(store, settings);
    get().selectOpponent('L2');
    get().selectLesson(LESSON, START, 'Spot and bonk');
    get().selectOpponent('CUSTOM');
    expect(saved).toEqual(['L2']);
    stop();
  });
});