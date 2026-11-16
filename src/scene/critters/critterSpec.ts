/**
 * Pure size language for the Critters (themed-critters design section 2). No three.js imports.
 *
 * Board units: a cell is 1.0, a tile 0.94. A mother is wider (to the tile edge), much taller and has more
 * features than a little one, but never wider than a tile, so neighbours do not overlap.
 */
export type CritterRole = 'mother' | 'little';

/** Footprint diameter on the board. */
export const MOTHER_FOOTPRINT = 0.92;
export const LITTLE_FOOTPRINT = 0.6;

/** Whole bounding-box height, including accessories (stem, crown, bonnet, bow, eye-stalks). */
export const MOTHER_HEIGHT = { min: 0.95, max: 1.15 } as const;
export const LITTLE_HEIGHT = { min: 0.42, max: 0.46 } as const;

/** The tallest a mother may be. The status badge and the camera fit derive from it. */
export const MOTHER_MAX_HEIGHT = MOTHER_HEIGHT.max;

/** The floating status badge: its height and the height of its centre above the tile. */
export const BADGE_HEIGHT = 0.4;
export const BADGE_CENTER_Y = MOTHER_MAX_HEIGHT + 0.12;

/** Tallest thing on the board (the top of the badge), so the camera never crops it. */
export const CRITTER_TOP_HEIGHT = BADGE_CENTER_Y + BADGE_HEIGHT / 2;

/** How far a sleeping creature settles toward the tile, in board units. */
export const SLEEP_SETTLE = 0.03;

/** Joint thickness and height; always below both silhouettes. */
export const JOINT_THICKNESS = { min: 0.14, max: 0.2 } as const;
export const JOINT_HEIGHT = 0.12;

/** How much bigger a mother must read (requirement 1.3), measured on whole bounding boxes. */
export const MIN_WIDTH_RATIO = 1.4;
export const MIN_HEIGHT_RATIO = 2;

/** The smallest guaranteed ratios given the ranges above. */
export const widthRatio = (): number => MOTHER_FOOTPRINT / LITTLE_FOOTPRINT;
export const heightRatio = (): number => MOTHER_HEIGHT.min / LITTLE_HEIGHT.max;

export const footprintOf = (role: CritterRole): number => (role === 'mother' ? MOTHER_FOOTPRINT : LITTLE_FOOTPRINT);
export const heightRangeOf = (role: CritterRole): { readonly min: number; readonly max: number } =>
  role === 'mother' ? MOTHER_HEIGHT : LITTLE_HEIGHT;