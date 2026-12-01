import { loadFont } from '@remotion/google-fonts/Fredoka';
import { SPOOKY_DARK, BATH_LIGHT } from '../../src/ui/theme/palettes';

/** The game's own palettes, so the video matches the app. */
export const SPOOKY = SPOOKY_DARK;
export const BATH = BATH_LIGHT;

export const { fontFamily: FONT } = loadFont('normal', { weights: ['500', '600', '700'], subsets: ['latin'] });

export const MONO = '"Cascadia Mono", Consolas, "Courier New", monospace';
