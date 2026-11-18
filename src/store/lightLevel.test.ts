import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LIGHT_LEVEL,
  isLightLevel,
  LIGHT_LEVEL_SCALE,
  LIGHT_LEVELS,
  lightScaleOf,
  parseLightLevel,
} from './lightLevel';

describe('LIGHT_LEVEL_SCALE', () => {
  it('lists the three steps dimmest first', () => {
    expect(LIGHT_LEVELS).toEqual(['dim', 'normal', 'bright']);
  });

  it('has a number for every step and no others', () => {
    expect(Object.keys(LIGHT_LEVEL_SCALE).sort()).toEqual([...LIGHT_LEVELS].sort());
  });

  it('Normal is exactly 1, so the scene is unchanged at the default', () => {
    expect(LIGHT_LEVEL_SCALE.normal).toBe(1);
    expect(DEFAULT_LIGHT_LEVEL).toBe('normal');
  });

  it('is bounded: 0 < Dim < 1 = Normal < Bright <= 1.5 (requirement 9.5)', () => {
    expect(LIGHT_LEVEL_SCALE.dim).toBeGreaterThan(0);
    expect(LIGHT_LEVEL_SCALE.dim).toBeLessThan(LIGHT_LEVEL_SCALE.normal);
    expect(LIGHT_LEVEL_SCALE.bright).toBeGreaterThan(LIGHT_LEVEL_SCALE.normal);
    expect(LIGHT_LEVEL_SCALE.bright).toBeLessThanOrEqual(1.5);
  });

  it('is in increasing order along LIGHT_LEVELS', () => {
    const values = LIGHT_LEVELS.map(lightScaleOf);
    expect(values).toEqual([...values].sort((a, b) => a - b));
  });
});

describe('parseLightLevel', () => {
  it.each(LIGHT_LEVELS)('keeps %s', (level) => {
    expect(parseLightLevel(level)).toBe(level);
    expect(isLightLevel(level)).toBe(true);
  });

  it.each([undefined, null, '', 'DIM', 'Normal', 'bright ', 'dark', 1, 0, true, {}, [], ['dim']])(
    'turns %j into normal',
    (raw) => {
      expect(parseLightLevel(raw)).toBe('normal');
      expect(isLightLevel(raw)).toBe(false);
    },
  );
});
