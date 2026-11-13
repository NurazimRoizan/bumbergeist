import type { Direction } from './types';

/**
 * Board geometry. Cells are numbered row-major, 0 at the top-left of an 8x8
 * board. There are three ways to move around it, on purpose:
 *
 * - `stepCell`: a true torus. Leaving one edge re-enters on the opposite edge
 *   of the same row or column. Used for bodies, Spin, Rocket Hop and the
 *   shape of a clone window.
 * - `scanStep`: "reading order". RIGHT/LEFT walk all 64 cells row by row,
 *   DOWN/UP walk them column by column, so a repeated scan sweeps the whole
 *   board. Used for clone-window start cells.
 * - `advanceCursor`: `scanStep` for the probe cursor, plus a parity switch so
 *   even steps (Frog Peek moves 2) visit every cell, not only half of them.
 */
export const BOARD_SIZE = 64;
export const GRID_WIDTH = 8;

/** Spin checks neighbors in this order. */
export const DIRECTIONS: readonly Direction[] = ['UP', 'RIGHT', 'DOWN', 'LEFT'];

/**
 * Wraps any integer address onto the 64-cell ring.
 * @deprecated v1 ring arithmetic. No gameplay rule uses it since v2; prefer
 * `stepCell`, `scanStep` or `advanceCursor`.
 */
export const wrapAddress = (addr: number): number =>
  ((addr % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE;

export const toRowCol = (index: number): { row: number; col: number } => ({
  row: Math.floor(index / GRID_WIDTH),
  col: index % GRID_WIDTH,
});

export const toIndex = (row: number, col: number): number => row * GRID_WIDTH + col;

const mod = (n: number, m: number): number => ((n % m) + m) % m;

export const oppositeOf = (direction: Direction): Direction => {
  switch (direction) {
    case 'UP':
      return 'DOWN';
    case 'DOWN':
      return 'UP';
    case 'LEFT':
      return 'RIGHT';
    case 'RIGHT':
      return 'LEFT';
  }
};

/** Moves `distance` tiles along `direction`, wrapping inside the row or column. */
export const stepCell = (index: number, direction: Direction, distance = 1): number => {
  const { row, col } = toRowCol(index);
  switch (direction) {
    case 'UP':
      return toIndex(mod(row - distance, GRID_WIDTH), col);
    case 'DOWN':
      return toIndex(mod(row + distance, GRID_WIDTH), col);
    case 'LEFT':
      return toIndex(row, mod(col - distance, GRID_WIDTH));
    case 'RIGHT':
      return toIndex(row, mod(col + distance, GRID_WIDTH));
  }
};

/** True when two cells are orthogonal neighbors on the torus (edges wrap). */
export const areTorusAdjacent = (a: number, b: number): boolean =>
  DIRECTIONS.some((direction) => stepCell(a, direction, 1) === b);

/** Shortest way around one 8-cell ring (a row or a column of the torus). */
const ringDistance = (a: number, b: number): number => {
  const d = Math.abs(a - b) % GRID_WIDTH;
  return Math.min(d, GRID_WIDTH - d);
};

/**
 * Walking distance between two cells on the torus: rows plus columns, each the
 * short way round. This is the "range" of the game (Bonk reaches 3).
 */
export const torusDistance = (a: number, b: number): number => {
  const from = toRowCol(a);
  const to = toRowCol(b);
  return ringDistance(from.row, to.row) + ringDistance(from.col, to.col);
};

/** The cell of 'cells' closest to 'from' (ties go to the lowest index), or null for an empty list. */
export const nearestCell = (from: number, cells: readonly number[]): number | null => {
  let best: number | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const cell of cells) {
    const distance = torusDistance(from, cell);
    if (distance < bestDistance || (distance === bestDistance && best !== null && cell < best)) {
      best = cell;
      bestDistance = distance;
    }
  }
  return best;
};

const isHorizontal = (direction: Direction): boolean => direction === 'LEFT' || direction === 'RIGHT';
const isForward = (direction: Direction): boolean => direction === 'RIGHT' || direction === 'DOWN';

/** Position of a cell in the scan order of a direction (row-major or column-major). */
const toScanPosition = (index: number, direction: Direction): number => {
  if (isHorizontal(direction)) return index;
  const { row, col } = toRowCol(index);
  return col * GRID_WIDTH + row;
};

const fromScanPosition = (position: number, direction: Direction): number => {
  if (isHorizontal(direction)) return position;
  return toIndex(position % GRID_WIDTH, Math.floor(position / GRID_WIDTH));
};

/** Moves along the scan order of `direction`; distances wrap modulo 64. */
export const scanStep = (index: number, direction: Direction, distance = 1): number => {
  const signed = isForward(direction) ? distance : -distance;
  return fromScanPosition(mod(toScanPosition(index, direction) + signed, BOARD_SIZE), direction);
};

/**
 * Moves a probe cursor. Odd distances equal `scanStep`. For an even distance,
 * each time the step passes the end of the scan order the cursor also swaps to
 * the neighbouring position of the other parity (flips the lowest bit), so it
 * walks the evens, then the odds, then the evens again, and 64 steps of 2 visit
 * every cell exactly once. Distances are expected to be 1..63.
 */
export const advanceCursor = (index: number, direction: Direction, distance: number): number => {
  const usable = Number.isInteger(distance) && distance > 0 && distance < BOARD_SIZE;
  if (!usable || distance % 2 !== 0) return scanStep(index, direction, distance);

  const position = toScanPosition(index, direction);
  const raw = isForward(direction) ? position + distance : position - distance;
  const wrapped = raw >= BOARD_SIZE || raw < 0;
  const moved = mod(raw, BOARD_SIZE);
  return fromScanPosition(wrapped ? moved ^ 1 : moved, direction);
};
