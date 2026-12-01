/**
 * The player's ambient light level (home-and-settings requirement 9): how bright the fill light of the 3D scene
 * is, without changing the theme. Pure data and parsing, so it runs in Vitest's node environment.
 */
export type LightLevel = 'dim' | 'normal' | 'bright';

/** The three steps, dimmest first (the order the settings control shows them). */
export const LIGHT_LEVELS: readonly LightLevel[] = ['dim', 'normal', 'bright'];

export const DEFAULT_LIGHT_LEVEL: LightLevel = 'normal';

/**
 * The factor each step applies to the ambient and hemisphere intensities (the fill light) and nothing else.
 * Normal is exactly 1, so the scene at Normal is the scene as the owner approved it. These first numbers are a
 * proposal; the owner approves the look of Dim and Bright in screenshots at task 7.3. One table, one place.
 */
export const LIGHT_LEVEL_SCALE: Readonly<Record<LightLevel, number>> = {
  dim: 0.35,
  normal: 1,
  bright: 1.9,
};

export const isLightLevel = (value: unknown): value is LightLevel =>
  value === 'dim' || value === 'normal' || value === 'bright';

/** Anything that is not one of the three steps becomes Normal. Never throws. */
export const parseLightLevel = (raw: unknown): LightLevel => (isLightLevel(raw) ? raw : DEFAULT_LIGHT_LEVEL);

/** The fill-light factor for a step. */
export const lightScaleOf = (level: LightLevel): number => LIGHT_LEVEL_SCALE[level];
