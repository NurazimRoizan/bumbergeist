import { GRID_WIDTH, toRowCol } from '../core';

/** Distance between neighboring tile centers in world units. */
export const TILE_PITCH = 1;
/** Half the width of the 8x8 board, measured to the outer tile edges. */
export const BOARD_HALF_EXTENT = (GRID_WIDTH * TILE_PITCH) / 2;

/**
 * World position of a board cell's center on the ground plane (y = 0).
 * Index 0 is the top-left of the screen: columns grow along +x, rows along +z
 * (toward the camera). These values are constants per cell, so they are safe to
 * use as initial JSX positions for meshes that animejs animates later.
 */
export const cellToWorld = (index: number): readonly [number, number, number] => {
  const { row, col } = toRowCol(index);
  const offset = (GRID_WIDTH - 1) / 2;
  return [(col - offset) * TILE_PITCH, 0, (row - offset) * TILE_PITCH];
};
