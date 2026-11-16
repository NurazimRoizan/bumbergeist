import { toRowCol } from '../../core';
import type { Palette } from '../../ui/theme/palettes';

/** Which of the two checker colors a cell uses: true for the lighter alternate (`tileAlt`). */
export const isAltTile = (index: number): boolean => {
  const { row, col } = toRowCol(index);
  return (row + col) % 2 === 1;
};

/** The base color of a tile in a palette: the 8x8 checker of `tile` and `tileAlt`. */
export const tileBaseColor = (palette: Palette, index: number): string => (isAltTile(index) ? palette.tileAlt : palette.tile);

/** Which species' Bonk-reach tint a tile shows, or null for none. */
export type ReachTint = 'PLAYER' | 'ENEMY' | null;

/** The color a tile should show: the reach tint when in reach, otherwise the checker color. */
export const tileColor = (palette: Palette, index: number, reach: ReachTint): string => {
  if (reach === 'PLAYER') return palette.reachPlayer;
  if (reach === 'ENEMY') return palette.reachEnemy;
  return tileBaseColor(palette, index);
};
