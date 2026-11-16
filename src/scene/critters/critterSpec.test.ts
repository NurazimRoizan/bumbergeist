import { describe, expect, it } from 'vitest';
import {
  BADGE_CENTER_Y,
  BADGE_HEIGHT,
  CRITTER_TOP_HEIGHT,
  JOINT_THICKNESS,
  LITTLE_FOOTPRINT,
  LITTLE_HEIGHT,
  MIN_HEIGHT_RATIO,
  MIN_WIDTH_RATIO,
  MOTHER_FOOTPRINT,
  MOTHER_HEIGHT,
  MOTHER_MAX_HEIGHT,
  footprintOf,
  heightRangeOf,
  heightRatio,
  widthRatio,
} from './critterSpec';

describe('critter size language', () => {
  it('makes a mother at least 1.4x wider and 2x taller than a little one, on whole bounding boxes', () => {
    expect(widthRatio()).toBeGreaterThanOrEqual(MIN_WIDTH_RATIO);
    expect(heightRatio()).toBeGreaterThanOrEqual(MIN_HEIGHT_RATIO);
  });

  it('keeps every footprint inside a tile (0.94)', () => {
    expect(MOTHER_FOOTPRINT).toBeLessThanOrEqual(0.94);
    expect(LITTLE_FOOTPRINT).toBeLessThan(MOTHER_FOOTPRINT);
  });

  it('has sensible height ranges', () => {
    expect(MOTHER_HEIGHT.min).toBeLessThan(MOTHER_HEIGHT.max);
    expect(LITTLE_HEIGHT.min).toBeLessThan(LITTLE_HEIGHT.max);
    expect(MOTHER_MAX_HEIGHT).toBe(MOTHER_HEIGHT.max);
  });

  it('puts the badge above the tallest mother and the camera top above the badge', () => {
    expect(BADGE_CENTER_Y - BADGE_HEIGHT / 2).toBeGreaterThan(MOTHER_MAX_HEIGHT - 0.2);
    expect(BADGE_CENTER_Y).toBeGreaterThan(MOTHER_MAX_HEIGHT);
    expect(CRITTER_TOP_HEIGHT).toBeCloseTo(BADGE_CENTER_Y + BADGE_HEIGHT / 2, 10);
    expect(CRITTER_TOP_HEIGHT).toBeGreaterThan(MOTHER_MAX_HEIGHT);
  });

  it('keeps joints thinner than a little one', () => {
    expect(JOINT_THICKNESS.max).toBeLessThan(LITTLE_FOOTPRINT);
  });

  it('looks up values by role', () => {
    expect(footprintOf('mother')).toBe(MOTHER_FOOTPRINT);
    expect(footprintOf('little')).toBe(LITTLE_FOOTPRINT);
    expect(heightRangeOf('mother')).toBe(MOTHER_HEIGHT);
    expect(heightRangeOf('little')).toBe(LITTLE_HEIGHT);
  });
});