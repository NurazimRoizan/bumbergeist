/**
 * Maps a palette to CSS custom properties. Pure: no DOM access, so the mapping is testable in
 * Vitest's node environment. `applyTheme.ts` (a later task) is what writes these to the page.
 */
import { PALETTE_KEYS } from './palettes';
import type { Palette, PaletteKey } from './palettes';

export type CssVarName = `--color-${string}`;

/** `playerBody` -> `player-body`, `surface2` -> `surface2`, `catSee` -> `cat-see`. */
export const kebabCase = (key: string): string => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** The CSS variable name for one palette key, e.g. `playerBody` -> `--color-player-body`. */
export const cssVarName = (key: PaletteKey): CssVarName => `--color-${kebabCase(key)}`;

/** Every palette key's variable name, in palette order. Used by the stylesheet contract test. */
export const CSS_VAR_NAMES: readonly CssVarName[] = PALETTE_KEYS.map(cssVarName);

/** One entry per palette key: `{ '--color-player-body': '#9ED8F5', ... }`. */
export const paletteToCssVars = (palette: Palette): Record<CssVarName, string> => {
  const vars: Record<CssVarName, string> = {};
  for (const key of PALETTE_KEYS) vars[cssVarName(key)] = palette[key];
  return vars;
};
