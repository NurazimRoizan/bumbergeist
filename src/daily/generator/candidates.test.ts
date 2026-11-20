import { describe, expect, it } from 'vitest';
import { MAX_BELT_LENGTH, MIN_BELT_LENGTH, STICKER_TYPES, torusDistance } from '../../core';
import { DAILY_LABELS, resolveRules } from '../puzzle';
import { FINISHER_KINDS, LABEL_SHAPES, PEEK_KINDS, TWISTS, buildCandidate, startsCleanly } from './candidates';
import type { DailyCandidate } from './candidates';
import { seededRandom } from './seeded';

const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);
const all = (): DailyCandidate[] => DAILY_LABELS.flatMap((label) => SEEDS.map((seed) => buildCandidate(seed, label)));

describe('seeded random', () => {
  it('is the project mulberry32: deterministic, in [0, 1), different seeds differ', () => {
    const a = seededRandom(7);
    const b = seededRandom(7);
    const first = Array.from({ length: 5 }, () => a());
    expect(Array.from({ length: 5 }, () => b())).toEqual(first);
    expect(first.every((n) => n >= 0 && n < 1)).toBe(true);
    expect(Array.from({ length: 5 }, seededRandom(8))).not.toEqual(first);
  });
});

describe('buildCandidate', () => {
  it('gives the same candidate for the same seed and label, and different ones for different seeds', () => {
    for (const label of DAILY_LABELS) {
      expect(buildCandidate(42, label)).toEqual(buildCandidate(42, label));
    }
    const keys = new Set(SEEDS.map((seed) => JSON.stringify(buildCandidate(seed, 'medium'))));
    expect(keys.size).toBeGreaterThan(290);
  });

  it('keeps the enemy, the round limit and the sticker set inside the label shape', () => {
    for (const c of all()) {
      const shape = LABEL_SHAPES[c.label];
      expect(c.match.enemyBelt.length).toBeGreaterThanOrEqual(shape.enemyLength[0]);
      expect(c.match.enemyBelt.length).toBeLessThanOrEqual(shape.enemyLength[1]);
      expect(c.match.maxRounds).toBeGreaterThanOrEqual(shape.rounds[0]);
      expect(c.match.maxRounds).toBeLessThanOrEqual(shape.rounds[1]);
      expect(c.match.enemyPatience).toBeGreaterThanOrEqual(4);
      expect(c.match.enemyPatience).toBeLessThanOrEqual(12);
      if (c.rules.allowed !== undefined) {
        expect(c.rules.allowed.length).toBeGreaterThanOrEqual(shape.allowedCount[0]);
        expect(c.rules.allowed.length).toBeLessThanOrEqual(shape.allowedCount[1]);
      }
      if (c.rules.maxLength !== undefined) {
        expect(c.rules.maxLength).toBeGreaterThanOrEqual(shape.beltLimit[0]);
        expect(c.rules.maxLength).toBeLessThanOrEqual(shape.beltLimit[1]);
      }
    }
  });

  it('always has a way to find a target and a way to win in a limited sticker set, each sticker once', () => {
    let limited = 0;
    for (const c of all()) {
      const { allowed } = c.rules;
      if (allowed === undefined) continue;
      limited++;
      expect(allowed.some((t) => PEEK_KINDS.includes(t))).toBe(true);
      expect(allowed.some((t) => FINISHER_KINDS.includes(t))).toBe(true);
      expect(new Set(allowed).size).toBe(allowed.length);
      expect(allowed.every((t) => STICKER_TYPES.includes(t))).toBe(true);
    }
    expect(limited).toBeGreaterThan(300);
  });

  it('always has at least one limit, and the twists list says what is on', () => {
    for (const c of all()) {
      expect(c.rules.allowed !== undefined || c.rules.maxLength !== undefined).toBe(true);
      expect(c.twists.includes('limitedStickers')).toBe(c.rules.allowed !== undefined);
      expect(c.twists.includes('beltLimit')).toBe(c.rules.maxLength !== undefined);
      expect(c.twists.includes('starGoal')).toBe(c.goalSticker !== null);
      expect(c.twists.includes('startCells')).toBe(c.match.playerHead !== null);
    }
  });

  it('every twist turns up, with and without it', () => {
    const candidates = all();
    for (const twist of TWISTS) {
      expect(candidates.some((c) => c.twists.includes(twist))).toBe(true);
      expect(candidates.some((c) => !c.twists.includes(twist))).toBe(true);
    }
  });

  it('asks for a 3-star sticker that is allowed', () => {
    for (const c of all()) {
      if (c.goalSticker !== null) expect(resolveRules(c.rules).allowed).toContain(c.goalSticker);
    }
  });

  it('puts the Critters on real, separate start cells that the engine accepts for every belt the player may build', () => {
    for (const c of all()) {
      const { maxLength } = resolveRules(c.rules);
      expect(maxLength).toBeGreaterThanOrEqual(MIN_BELT_LENGTH);
      expect(maxLength).toBeLessThanOrEqual(MAX_BELT_LENGTH);
      expect(startsCleanly(c.match, maxLength)).toBe(true);
      const { playerHead, enemyHead } = c.match;
      expect(playerHead === null).toBe(enemyHead === null);
      if (playerHead !== null && enemyHead !== null) {
        expect(Number.isInteger(playerHead) && playerHead >= 0 && playerHead < 64).toBe(true);
        expect(Number.isInteger(enemyHead) && enemyHead >= 0 && enemyHead < 64).toBe(true);
        expect(torusDistance(playerHead, enemyHead)).toBeGreaterThanOrEqual(4);
      }
    }
  });
});

describe('startsCleanly', () => {
  it('is false when the engine refuses a belt length, true otherwise', () => {
    const c = buildCandidate(3, 'easy');
    expect(startsCleanly(c.match, 6)).toBe(true);
    // The same cell for both Critters always overlaps.
    expect(startsCleanly({ ...c.match, playerHead: 10, enemyHead: 10 }, 6)).toBe(false);
  });
});
