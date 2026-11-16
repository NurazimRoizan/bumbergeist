import { THEMES } from '../theme/themes';
import type { SpeciesKey, ThemeId } from '../theme/themes';

/** One winner drawing per species singular in `THEMES`. */
export const FIGURE_KEYS = ['ghost', 'pumpkin', 'duck', 'crab'] as const;
export type FigureKey = (typeof FIGURE_KEYS)[number];

/** The drawing for a theme and species, e.g. `('bath-light', 'ENEMY')` is "crab"; null if none exists. */
export const winnerFigureKey = (themeId: ThemeId, species: SpeciesKey): FigureKey | null => {
  const singular = THEMES[themeId].species[species].singular;
  return FIGURE_KEYS.find((key) => key === singular) ?? null;
};