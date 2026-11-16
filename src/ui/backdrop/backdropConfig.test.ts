import { describe, expect, it } from 'vitest';
import {
  BACKDROP_NODE_BUDGET,
  BUBBLE_COUNT,
  STAR_COUNT,
  WISP_COUNT,
  layoutBubbles,
  layoutStars,
  layoutWisps,
  seededRandom,
} from './backdropConfig';

describe('seededRandom', () => {
  it('repeats for the same seed and differs for another', () => {
    const a = seededRandom(7);
    const b = seededRandom(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(seededRandom(8)()).not.toBe(seededRandom(7)());
  });

  it('stays inside [0, 1)', () => {
    const random = seededRandom(123);
    for (let i = 0; i < 1000; i++) {
      const value = random();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('backdrop layout', () => {
  it('is deterministic: the same call gives the same layout', () => {
    expect(layoutStars()).toEqual(layoutStars());
    expect(layoutWisps()).toEqual(layoutWisps());
    expect(layoutBubbles()).toEqual(layoutBubbles());
  });

  it('has the documented counts', () => {
    expect(layoutStars()).toHaveLength(STAR_COUNT);
    expect(layoutWisps()).toHaveLength(WISP_COUNT);
    expect(layoutBubbles()).toHaveLength(BUBBLE_COUNT);
  });

  it('keeps each theme under the node budget (plus the moon or sun glow)', () => {
    expect(STAR_COUNT + WISP_COUNT + 1).toBeLessThan(BACKDROP_NODE_BUDGET);
    expect(BUBBLE_COUNT + 1).toBeLessThan(BACKDROP_NODE_BUDGET);
  });

  it('keeps stars inside the arena and in the sky (upper part)', () => {
    for (const star of layoutStars()) {
      expect(star.x).toBeGreaterThanOrEqual(0);
      expect(star.x).toBeLessThanOrEqual(100);
      expect(star.y).toBeGreaterThanOrEqual(0);
      expect(star.y).toBeLessThanOrEqual(70);
      expect(star.size).toBeGreaterThan(0);
    }
  });

  it('keeps wisps inside the arena height with sensible timings and a start phase', () => {
    for (const wisp of layoutWisps()) {
      expect(wisp.y).toBeGreaterThanOrEqual(0);
      expect(wisp.y).toBeLessThanOrEqual(80);
      expect(wisp.widthPct).toBeGreaterThan(0);
      expect(wisp.crossMs).toBeGreaterThan(20000);
      expect(wisp.phase).toBeGreaterThanOrEqual(0);
      expect(wisp.phase).toBeLessThan(1);
    }
  });

  it('spreads the bubbles across the whole width, including the middle', () => {
    const xs = layoutBubbles().map((b) => b.x);
    expect(xs.filter((x) => x > 33 && x < 67).length).toBeGreaterThanOrEqual(3);
    expect(xs.filter((x) => x <= 33).length).toBeGreaterThanOrEqual(3);
    expect(xs.filter((x) => x >= 67).length).toBeGreaterThanOrEqual(3);
  });
  it('keeps bubbles inside the arena width with positive timings', () => {
    for (const bubble of layoutBubbles()) {
      expect(bubble.x).toBeGreaterThanOrEqual(0);
      expect(bubble.x).toBeLessThanOrEqual(100);
      expect(bubble.riseMs).toBeGreaterThan(0);
      expect(bubble.phase).toBeGreaterThanOrEqual(0);
      expect(bubble.phase).toBeLessThan(1);
      expect(bubble.size).toBeGreaterThan(0);
    }
  });

  it('honours a custom count', () => {
    expect(layoutStars(5)).toHaveLength(5);
    expect(layoutStars(0)).toEqual([]);
  });
});