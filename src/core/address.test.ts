import { describe, expect, it } from 'vitest';
import {
  advanceCursor,
  areTorusAdjacent,
  BOARD_SIZE,
  DIRECTIONS,
  nearestCell,
  oppositeOf,
  scanStep,
  stepCell,
  toIndex,
  toRowCol,
  torusDistance,
  wrapAddress,
} from './address';

describe('wrapAddress', () => {
  it.each([
    [0, 0],
    [63, 63],
    [64, 0],
    [65, 1],
    [127, 63],
    [-1, 63],
    [-64, 0],
    [-65, 63],
    [62 + 5, 3],
  ])('wraps %i to %i', (input, expected) => {
    expect(wrapAddress(input)).toBe(expected);
  });
});

describe('toRowCol / toIndex', () => {
  it('round-trips all 64 indices', () => {
    for (let i = 0; i < BOARD_SIZE; i++) {
      const { row, col } = toRowCol(i);
      expect(row).toBe(Math.floor(i / 8));
      expect(col).toBe(i % 8);
      expect(toIndex(row, col)).toBe(i);
    }
  });

  it('maps spawn points to the spec rows/cols', () => {
    expect(toRowCol(8)).toEqual({ row: 1, col: 0 });
    expect(toRowCol(49)).toEqual({ row: 6, col: 1 });
  });
});

describe('oppositeOf', () => {
  it('pairs up/down and left/right', () => {
    expect(oppositeOf('UP')).toBe('DOWN');
    expect(oppositeOf('DOWN')).toBe('UP');
    expect(oppositeOf('LEFT')).toBe('RIGHT');
    expect(oppositeOf('RIGHT')).toBe('LEFT');
    for (const d of DIRECTIONS) expect(oppositeOf(oppositeOf(d))).toBe(d);
  });
});

describe('stepCell (torus)', () => {
  it('moves one tile in each direction inside the board', () => {
    expect(stepCell(27, 'UP')).toBe(19);
    expect(stepCell(27, 'DOWN')).toBe(35);
    expect(stepCell(27, 'LEFT')).toBe(26);
    expect(stepCell(27, 'RIGHT')).toBe(28);
  });

  it('wraps inside the row or column on all four edges', () => {
    expect(stepCell(7, 'RIGHT')).toBe(0); // col 7 -> col 0, SAME row (not the next row)
    expect(stepCell(8, 'LEFT')).toBe(15); // col 0 -> col 7, same row
    expect(stepCell(3, 'UP')).toBe(59); // row 0 -> row 7, same column
    expect(stepCell(59, 'DOWN')).toBe(3); // row 7 -> row 0, same column
  });

  it('accepts zero, negative and large distances', () => {
    expect(stepCell(10, 'RIGHT', 0)).toBe(10);
    expect(stepCell(10, 'RIGHT', -3)).toBe(stepCell(10, 'LEFT', 3));
    expect(stepCell(10, 'DOWN', 20)).toBe(stepCell(10, 'DOWN', 4));
  });

  it('returns to the start after 8 steps in any direction, from every cell', () => {
    for (let i = 0; i < BOARD_SIZE; i++) {
      for (const d of DIRECTIONS) {
        expect(stepCell(i, d, 8)).toBe(i);
        expect(stepCell(stepCell(i, d, 3), oppositeOf(d), 3)).toBe(i);
      }
    }
  });
});

describe('areTorusAdjacent', () => {
  it('is true for ordinary and edge-wrapped neighbors', () => {
    expect(areTorusAdjacent(9, 10)).toBe(true);
    expect(areTorusAdjacent(9, 17)).toBe(true);
    expect(areTorusAdjacent(7, 0)).toBe(true); // wraps within row 0
    expect(areTorusAdjacent(0, 56)).toBe(true); // wraps within column 0
  });

  it('is false for diagonals, the same cell and distant cells', () => {
    expect(areTorusAdjacent(9, 18)).toBe(false);
    expect(areTorusAdjacent(9, 9)).toBe(false);
    expect(areTorusAdjacent(0, 2)).toBe(false);
    expect(areTorusAdjacent(7, 8)).toBe(false); // 7 -> 8 is the v1 ring skew, not a neighbor
  });
});

describe('scanStep (reading order)', () => {
  it('RIGHT and LEFT walk the 64 cells row by row, like the v1 ring', () => {
    expect(scanStep(7, 'RIGHT')).toBe(8); // end of row 0 continues on row 1
    expect(scanStep(63, 'RIGHT')).toBe(0);
    expect(scanStep(0, 'LEFT')).toBe(63);
    expect(scanStep(8, 'LEFT')).toBe(7);
    for (let i = 0; i < BOARD_SIZE; i++) expect(scanStep(i, 'RIGHT', 5)).toBe(wrapAddress(i + 5));
  });

  it('DOWN and UP walk the cells column by column', () => {
    expect(scanStep(0, 'DOWN')).toBe(8);
    expect(scanStep(56, 'DOWN')).toBe(1); // bottom of column 0 continues at the top of column 1
    expect(scanStep(63, 'DOWN')).toBe(0);
    expect(scanStep(1, 'UP')).toBe(56);
    expect(scanStep(0, 'UP')).toBe(63);
  });

  it('visits all 64 cells in 64 steps of 1, or of 5, in every direction', () => {
    for (const d of DIRECTIONS) {
      for (const step of [1, 5]) {
        const seen = new Set<number>();
        let cell = 10;
        for (let i = 0; i < BOARD_SIZE; i++) {
          seen.add(cell);
          cell = scanStep(cell, d, step);
        }
        expect(seen.size).toBe(BOARD_SIZE);
      }
    }
  });
});

describe('advanceCursor', () => {
  it('equals scanStep for odd distances', () => {
    for (let i = 0; i < BOARD_SIZE; i++) {
      for (const d of DIRECTIONS) expect(advanceCursor(i, d, 5)).toBe(scanStep(i, d, 5));
    }
  });

  it('equals scanStep for an even distance until the end of the scan order is passed', () => {
    expect(advanceCursor(8, 'RIGHT', 2)).toBe(10);
    expect(advanceCursor(60, 'RIGHT', 2)).toBe(62);
    expect(advanceCursor(10, 'LEFT', 2)).toBe(8);
  });

  it('switches parity when an even step wraps (v1 would have stayed on the same parity)', () => {
    expect(advanceCursor(62, 'RIGHT', 2)).toBe(1); // v1: 0
    expect(advanceCursor(63, 'RIGHT', 2)).toBe(0); // v1: 1
    expect(advanceCursor(1, 'LEFT', 2)).toBe(62); // v1: 63
    expect(advanceCursor(0, 'LEFT', 2)).toBe(63); // v1: 62
  });

  it('visits all 64 cells exactly once in 64 steps of 2, from every start cell and direction', () => {
    for (const d of DIRECTIONS) {
      for (let start = 0; start < BOARD_SIZE; start++) {
        const seen = new Set<number>();
        let cell = start;
        for (let i = 0; i < BOARD_SIZE; i++) {
          seen.add(cell);
          cell = advanceCursor(cell, d, 2);
        }
        expect(seen.size).toBe(BOARD_SIZE);
        expect(cell).toBe(start); // and the walk is a closed cycle of 64
      }
    }
  });

  it('falls back to scanStep for unusable distances', () => {
    expect(advanceCursor(5, 'RIGHT', 0)).toBe(5);
    expect(advanceCursor(5, 'RIGHT', 64)).toBe(5);
    expect(advanceCursor(5, 'RIGHT', -2)).toBe(3);
  });
});

describe('torusDistance and nearestCell', () => {
  it('is rows plus columns, each the short way round', () => {
    expect(torusDistance(0, 0)).toBe(0);
    expect(torusDistance(0, 1)).toBe(1);
    expect(torusDistance(0, 7)).toBe(1); // wraps along the row
    expect(torusDistance(0, 56)).toBe(1); // wraps along the column
    expect(torusDistance(0, 36)).toBe(8); // 4 rows + 4 columns: the farthest tile
    expect(torusDistance(8, 40)).toBe(4); // rows 1 and 5 are 4 apart whichever way you go
  });

  it('is symmetric and never more than 8', () => {
    for (let a = 0; a < BOARD_SIZE; a += 5) {
      for (let b = 0; b < BOARD_SIZE; b++) {
        expect(torusDistance(a, b)).toBe(torusDistance(b, a));
        expect(torusDistance(a, b)).toBeLessThanOrEqual(8);
      }
    }
  });

  it("nearestCell picks the closest tile, ties to the lowest index, null for none", () => {
    expect(nearestCell(0, [36, 9, 2])).toBe(2);
    expect(nearestCell(0, [2, 16])).toBe(2); // both are 2 away: lowest index
    expect(nearestCell(0, [])).toBeNull();
  });
});