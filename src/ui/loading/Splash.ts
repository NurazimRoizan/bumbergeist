import { THEMES } from '../theme/themes';
import type { ThemeId } from '../theme/themes';

/**
 * The colors of the splash that lives in `index.html` (home-and-settings requirement 8.1 and 8.8). The splash
 * paints before any JavaScript runs, so it cannot read the palette; its colors are copied into `index.html` as
 * `--sp-*` custom properties, one block per theme. This module says which palette color each one is, and
 * `Splash.test.ts` fails when `index.html` and the palettes drift apart.
 */
export const SPLASH_VARS = [
  '--sp-sky-top',
  '--sp-sky-bottom',
  '--sp-canvas',
  '--sp-ink',
  '--sp-fill',
  '--sp-body',
  '--sp-accent',
  '--sp-line',
] as const;

export type SplashVar = (typeof SPLASH_VARS)[number];

/** The value each splash variable must have for a theme, taken from the palette (the outline is the `--on-bright` color). */
export const splashColors = (themeId: ThemeId): Readonly<Record<SplashVar, string>> => {
  const { palette, mode } = THEMES[themeId];
  return {
    '--sp-sky-top': palette.sceneBackground,
    '--sp-sky-bottom': palette.sceneFog,
    '--sp-canvas': palette.canvas,
    '--sp-ink': palette.ink,
    '--sp-fill': palette.player,
    '--sp-body': palette.playerBody,
    '--sp-accent': palette.playerAccent,
    '--sp-line': mode === 'dark' ? palette.canvas : palette.ink,
  };
};
