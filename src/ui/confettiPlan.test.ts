import { describe, expect, it } from 'vitest';
import { CONFETTI_MAX_TOTAL_MS, confettiPalette, planConfetti } from './confettiPlan';

/** Small seeded generator (mulberry32) so tests are repeatable. */
const seeded = (seed: number): (() => number) => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

describe('planConfetti', () => {
  it('returns the requested number of pieces, and none for 0 or negative', () => {
    expect(planConfetti(70, seeded(1))).toHaveLength(70);
    expect(planConfetti(0, seeded(1))).toEqual([]);
    expect(planConfetti(-5, seeded(1))).toEqual([]);
  });

  it('keeps every value inside its documented range', () => {
    for (const piece of planConfetti(500, seeded(7))) {
      expect(piece.x).toBeGreaterThanOrEqual(0);
      expect(piece.x).toBeLessThanOrEqual(1);
      expect(Math.abs(piece.drift)).toBeLessThanOrEqual(120);
      expect(piece.fall).toBeGreaterThanOrEqual(0.7);
      expect(piece.fall).toBeLessThanOrEqual(1);
      expect(Math.abs(piece.rotation)).toBeLessThanOrEqual(720);
      expect(piece.size).toBeGreaterThanOrEqual(6);
      expect(piece.size).toBeLessThanOrEqual(12);
      expect(piece.delay).toBeGreaterThanOrEqual(0);
      expect(piece.duration).toBeGreaterThanOrEqual(1200);
    }
  });

  it('finishes within 2.5 s even for the most extreme random sources', () => {
    for (const extreme of [() => 0, () => 0.999999999]) {
      for (const piece of planConfetti(20, extreme)) {
        expect(piece.delay + piece.duration).toBeLessThanOrEqual(CONFETTI_MAX_TOTAL_MS);
        expect(confettiPalette()).toContain(piece.color);
      }
    }
  });

  it('only uses palette colors', () => {
    for (const piece of planConfetti(300, seeded(3))) expect(confettiPalette()).toContain(piece.color);
  });

  it('is deterministic for the same random sequence and differs for another', () => {
    expect(planConfetti(40, seeded(5))).toEqual(planConfetti(40, seeded(5)));
    expect(planConfetti(40, seeded(5))).not.toEqual(planConfetti(40, seeded(6)));
  });
});
