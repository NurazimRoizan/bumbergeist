import { describe, expect, it } from 'vitest';
import { cellRect, computeLayout } from './layout';
import { MAGNIFIER_SCALE, magnifiedPoint, magnifierLayout, overviewSize } from './overlays';

describe('the magnifier and the overview map', () => {
  const shown = computeLayout({ cells: 10000, width: 860, maxHeight: 600, minTile: 2 });

  it('draws the same rows and columns with tiles five times bigger', () => {
    const big = magnifierLayout(shown);
    expect(big.cols).toBe(shown.cols);
    expect(big.rows).toBe(shown.rows);
    expect(big.tile).toBeCloseTo(shown.tile * MAGNIFIER_SCALE);
  });

  it('maps the middle of a cell to the middle of the same cell in the magnifier, and stays inside the arena at the edges', () => {
    const big = magnifierLayout(shown);
    for (const cell of [0, 1, shown.cols, 4321, 9999]) {
      const small = cellRect(shown, cell);
      const large = cellRect(big, cell);
      const at = magnifiedPoint(shown, big, { x: small.x + small.w / 2, y: small.y + small.h / 2 });
      // The middle of the cell, give or take the gap that scales with the tile size.
      expect(Math.abs(at.x - (large.x + large.w / 2))).toBeLessThanOrEqual(large.w);
      expect(Math.abs(at.y - (large.y + large.h / 2))).toBeLessThanOrEqual(large.h);
    }
    const outside = magnifiedPoint(shown, big, { x: -50, y: shown.height + 500 });
    expect(outside.x).toBeGreaterThanOrEqual(big.gutter);
    expect(outside.y).toBeLessThanOrEqual(big.height + big.rowGap);
  });

  it('keeps the arena\'s shape in a map of at most 160 x 100', () => {
    const map = overviewSize(shown);
    expect(map.width).toBeLessThanOrEqual(160);
    expect(map.height).toBeLessThanOrEqual(100);
    expect(map.width / map.height).toBeCloseTo(shown.width / shown.height, 0);
  });
});
