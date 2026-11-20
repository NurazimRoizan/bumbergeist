import { describe, expect, it } from 'vitest';
import type { BeltEntry } from '../core';
import { bestStars, meetsStarGoal, starsFor } from './stars';
import type { MatchOutcome, StarLevel } from './stars';

const PEEK_BONK: BeltEntry[] = [{ type: 'PEEK_HOP', direction: 'DOWN' }, { type: 'BONK_HAMMER', direction: 'UP' }];
const WITH_FAR: BeltEntry[] = [{ type: 'PEEK_FAR', direction: 'RIGHT' }, { type: 'BONK_HAMMER', direction: 'UP' }];

const KO_LEVEL: StarLevel = { par: { rounds: 12, beltLength: 3, reason: 'KNOCKOUT' } };
const TILES_LEVEL: StarLevel = { par: { rounds: 20, beltLength: 3, reason: 'TIME_LIMIT' } };
const GOAL_LEVEL: StarLevel = { par: { rounds: 12, beltLength: 3, reason: 'KNOCKOUT' }, starGoal: { sticker: 'PEEK_FAR', withinRounds: 10 } };

const out = (patch: Partial<MatchOutcome>): MatchOutcome => ({ winner: 'PLAYER', reason: 'KNOCKOUT', rounds: 12, belt: PEEK_BONK, ...patch });

describe('starsFor without a star goal', () => {
  it('gives 0 for a loss, a draw or an unfinished match', () => {
    expect(starsFor(KO_LEVEL, out({ winner: 'ENEMY' }))).toBe(0);
    expect(starsFor(KO_LEVEL, out({ winner: 'DRAW', reason: 'TIME_LIMIT' }))).toBe(0);
    expect(starsFor(KO_LEVEL, out({ winner: null, reason: null }))).toBe(0);
  });

  it('gives 1 for a win on tiles, 2 for a slow knockout, 3 for a knockout within par', () => {
    expect(starsFor(KO_LEVEL, out({ reason: 'TIME_LIMIT', rounds: 60 }))).toBe(1);
    expect(starsFor(KO_LEVEL, out({ rounds: 13 }))).toBe(2);
    expect(starsFor(KO_LEVEL, out({ rounds: 12 }))).toBe(3);
    expect(starsFor(KO_LEVEL, out({ rounds: 4 }))).toBe(3);
  });

  it('gives a win on tiles 2 stars when the level is meant to be won on tiles', () => {
    expect(starsFor(TILES_LEVEL, out({ reason: 'TIME_LIMIT', rounds: 20 }))).toBe(2);
    expect(starsFor(TILES_LEVEL, out({ reason: 'KNOCKOUT', rounds: 15 }))).toBe(3);
  });
});

describe('starsFor with a star goal (D90)', () => {
  it('gives 3 only for a win with the sticker by the round', () => {
    expect(starsFor(GOAL_LEVEL, out({ belt: WITH_FAR, rounds: 10 }))).toBe(3);
    expect(starsFor(GOAL_LEVEL, out({ belt: WITH_FAR, rounds: 11 }))).toBe(2);
    expect(starsFor(GOAL_LEVEL, out({ belt: PEEK_BONK, rounds: 2 }))).toBe(2);
  });

  it('accepts a win on tiles for the goal when it is in time', () => {
    const tilesGoal: StarLevel = { ...TILES_LEVEL, starGoal: { sticker: 'SHELL_HIDE', withinRounds: 20 } };
    const shell: BeltEntry[] = [{ type: 'SHELL_HIDE', direction: 'UP' }, { type: 'CLONE_EGG', direction: 'UP' }];
    expect(starsFor(tilesGoal, out({ belt: shell, reason: 'TIME_LIMIT', rounds: 20 }))).toBe(3);
    expect(starsFor(tilesGoal, out({ belt: PEEK_BONK, reason: 'TIME_LIMIT', rounds: 20 }))).toBe(2);
  });

  it('never gives stars for a loss, even with the sticker', () => {
    expect(meetsStarGoal(GOAL_LEVEL, out({ winner: 'ENEMY', belt: WITH_FAR, rounds: 3 }))).toBe(false);
    expect(starsFor(GOAL_LEVEL, out({ winner: 'ENEMY', belt: WITH_FAR, rounds: 3 }))).toBe(0);
  });
});

describe('bestStars', () => {
  it('keeps the higher count', () => {
    expect(bestStars(2, 1)).toBe(2);
    expect(bestStars(0, 3)).toBe(3);
    expect(bestStars(1, 1)).toBe(1);
  });
});
