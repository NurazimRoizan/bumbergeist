/**
 * Pure layout data for the arena backdrop (stars, wisps, bubbles). No DOM, no React: positions come from a
 * seeded generator, so the same theme always draws the same sky and the tests can pin it down.
 */

/** A small, fast, seedable random generator (mulberry32). Returns numbers in [0, 1). */
export const seededRandom = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const between = (random: () => number, min: number, max: number): number => min + random() * (max - min);

export interface Star {
  /** Position as a percentage of the arena (0..100). */
  readonly x: number;
  readonly y: number;
  /** Diameter in px. */
  readonly size: number;
  readonly twinkleMs: number;
  readonly delayMs: number;
}

export interface Wisp {
  /** Vertical position (% of the arena) and width (% of the arena). Wisps may drift over the board. */
  readonly y: number;
  readonly widthPct: number;
  /** Time to cross the whole arena once, then wrap around (ms). */
  readonly crossMs: number;
  /** Slow up-and-down bob while crossing: one swing time (ms) and its height (px). */
  readonly bobMs: number;
  readonly bobPx: number;
  /** Where in its journey it starts (0..1), so the sky is already populated on load. */
  readonly phase: number;
}

export interface Bubble {
  /** Horizontal position (%), diameter (px) and how long one rise takes. They rise from the bottom edge over the board. */
  readonly x: number;
  readonly size: number;
  readonly riseMs: number;
  /** Sideways sway in px. */
  readonly swayPx: number;
  /** Where in its rise it starts (0..1). */
  readonly phase: number;
}
/** Counts per theme. Together with the one moon or sun glow they stay under `BACKDROP_NODE_BUDGET`. */
export const STAR_COUNT = 24;
export const WISP_COUNT = 3;
export const BUBBLE_COUNT = 12;
/** Design limit: fewer than 40 DOM nodes per theme (themed-ui-restyle design section 5). */
export const BACKDROP_NODE_BUDGET = 40;

const STAR_SEED = 0x5747a2;
const WISP_SEED = 0x71c3e9;
const BUBBLE_SEED = 0xb0bb1e;

/** Stars fill the upper 70 % of the arena; the board sits below the middle. */
export const layoutStars = (count: number = STAR_COUNT): Star[] => {
  const random = seededRandom(STAR_SEED);
  return Array.from({ length: count }, () => ({
    x: between(random, 2, 98),
    y: between(random, 2, 70),
    size: between(random, 2, 4.5),
    twinkleMs: between(random, 1600, 4200),
    delayMs: between(random, 0, 3000),
  }));
};

export const layoutWisps = (count: number = WISP_COUNT): Wisp[] => {
  const random = seededRandom(WISP_SEED);
  return Array.from({ length: count }, () => ({
    y: between(random, 5, 75),
    widthPct: between(random, 36, 60),
    crossMs: between(random, 38000, 64000),
    bobMs: between(random, 5000, 9000),
    bobPx: between(random, 10, 26),
    phase: random(),
  }));
};

/** Bubbles are spread evenly across the width (so some rise right through the middle of the board). */
export const layoutBubbles = (count: number = BUBBLE_COUNT): Bubble[] => {
  const random = seededRandom(BUBBLE_SEED);
  return Array.from({ length: count }, (_, i) => ({
    x: 3 + ((i + random()) / count) * 94,
    size: between(random, 14, 46),
    riseMs: between(random, 9000, 17000),
    swayPx: between(random, 8, 28),
    phase: random(),
  }));
};