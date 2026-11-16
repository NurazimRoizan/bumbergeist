import { useThemeStore } from '../../store/themeStore';
import { speciesName } from './themes';
import type { SpeciesKey } from './themes';

/** The active theme's display name for a species ("Ghosts", "Crabs", ...). Updates when the theme changes. */
export const useSpeciesName = (species: SpeciesKey): string => useThemeStore((s) => speciesName(s.themeId, species));