import { describe, expect, it } from 'vitest';
import { cellRect, computeLayout } from './layout';
import {
  boxToLayout,
  cellAtPoint,
  clampPan,
  clampZoom,
  keepCellVisible,
  magnifierOn,
  MAX_ZOOM,
  originOf,
  panAfterZoom,
  panToCell,
  stepZoom,
  viewRect,
  zoomedLayout,
} from './zoom';

const box = { width: 600, height: 400 };
const fitOf = (cells: number) => computeLayout({ cells, width: box.width, maxHeight: box.height, minTile: 2 });

describe('zoom levels', () => {
  it('stays between whole arena and 8 times, in steps of a quarter', () => {
    expect(clampZoom(0.2)).toBe(1);
    expect(clampZoom(20)).toBe(MAX_ZOOM);
    expect(clampZoom(2.13)).toBe(2.25);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  it('moves with + and - and reaches both ends, never past them', () => {
    let level = 1;
    const seen = [level];
    for (let i = 0; i < 30 && level < MAX_ZOOM; i += 1) {
      level = stepZoom(level, 1);
      expect(level).toBeGreaterThan(seen.at(-1) ?? 0);
      seen.push(level);
    }
    expect(level).toBe(MAX_ZOOM);
    expect(stepZoom(MAX_ZOOM, 1)).toBe(MAX_ZOOM);
    for (let i = 0; i < 30 && level > 1; i += 1) level = stepZoom(level, -1);
    expect(level).toBe(1);
    expect(stepZoom(1, -1)).toBe(1);
    expect(stepZoom(1, 1)).toBeGreaterThan(1);
  });
});

describe('the zoomed layout', () => {
  it('is the fit layout at 1, and has the same rows and columns with bigger tiles above it', () => {
    const fit = fitOf(10000);
    expect(zoomedLayout(fit, 1)).toBe(fit);
    const big = zoomedLayout(fit, 4);
    expect(big.cols).toBe(fit.cols);
    expect(big.rows).toBe(fit.rows);
    expect(big.tile).toBeCloseTo(fit.tile * 4);
    expect(big.width).toBeGreaterThan(box.width);
    expect(big.height).toBeGreaterThan(box.height);
  });

  it('turns the magnifier on by default only for tiny tiles', () => {
    expect(magnifierOn('auto', 3)).toBe(true);
    expect(magnifierOn('auto', 8)).toBe(false);
    expect(magnifierOn('on', 20)).toBe(true);
    expect(magnifierOn('off', 2)).toBe(false);
  });
});

describe('pan', () => {
  const fit = fitOf(2000);
  const big = zoomedLayout(fit, 4);

  it('is kept inside the layout, and the layout is centered where it is smaller than the box', () => {
    const far = clampPan(box, big, { x: 1e6, y: -50 });
    expect(far.x).toBeCloseTo(big.width - box.width);
    expect(far.y).toBe(0);
    const at = originOf(box, fit, { x: 99, y: 99 });
    expect(at.x).toBeGreaterThanOrEqual(0);
    expect(at.y).toBeGreaterThanOrEqual(0);
    expect(at.x * 2 + fit.width).toBeLessThanOrEqual(box.width);
  });

  it('says which part of the layout shows', () => {
    const view = viewRect(box, big, { x: 120, y: 80 });
    expect(view).toEqual({ x: 120, y: 80, w: box.width, h: box.height });
    const whole = viewRect(box, fit, { x: 0, y: 0 });
    expect(whole.w).toBe(fit.width);
    expect(whole.h).toBe(fit.height);
  });

  it('finds the cell under a point of the box at any zoom and pan', () => {
    for (const [layout, pan] of [
      [fit, { x: 0, y: 0 }],
      [big, { x: 0, y: 0 }],
      [big, { x: 300, y: 200 }],
    ] as const) {
      let checked = 0;
      for (let cell = 0; cell < layout.cells; cell += 37) {
        const rect = cellRect(layout, cell);
        const origin = originOf(box, layout, pan);
        const point = { x: origin.x + rect.x + rect.w / 2, y: origin.y + rect.y + rect.h / 2 };
        if (point.x < 0 || point.y < 0 || point.x > box.width || point.y > box.height) continue;
        expect(cellAtPoint(box, layout, pan, point)).toBe(cell);
        const back = boxToLayout(box, layout, pan, point);
        expect(back.x).toBeCloseTo(rect.x + rect.w / 2);
        checked += 1;
      }
      expect(checked).toBeGreaterThan(3);
    }
  });

  it('centers a cell, and moves the view only as far as needed to show one', () => {
    const cell = 1234;
    const centered = panToCell(box, big, cell);
    const rect = cellRect(big, cell);
    expect(centered.x + box.width / 2).toBeCloseTo(rect.x + rect.w / 2, 0);
    // Already visible: no move.
    expect(keepCellVisible(box, big, centered, cell)).toEqual(centered);
    // Far to the right and down: the cell ends up inside the view.
    const last = big.cells - 1;
    const moved = keepCellVisible(box, big, { x: 0, y: 0 }, last);
    const lastRect = cellRect(big, last);
    expect(lastRect.x).toBeGreaterThanOrEqual(moved.x);
    expect(lastRect.x + lastRect.w).toBeLessThanOrEqual(moved.x + box.width + 0.001);
    expect(lastRect.y).toBeGreaterThanOrEqual(moved.y);
    expect(lastRect.y + lastRect.h).toBeLessThanOrEqual(moved.y + box.height + 0.001);
    // Back to the first cell: the view returns to the top, with the cell inside it.
    const back = keepCellVisible(box, big, moved, 0);
    expect(back.y).toBe(0);
    expect(back.x).toBeLessThanOrEqual(cellRect(big, 0).x);
  });

  it('keeps the part under the pointer in place when the zoom changes', () => {
    const anchor = { x: 200, y: 150 };
    const before = zoomedLayout(fit, 2);
    const pan = { x: 40, y: 30 };
    const cellBefore = cellAtPoint(box, before, pan, anchor);
    const after = zoomedLayout(fit, 5);
    const next = panAfterZoom(box, before, after, pan, anchor);
    const cellAfter = cellAtPoint(box, after, next, anchor);
    expect(cellBefore).not.toBeNull();
    // The same cell, or a neighbour on the same row: the layouts differ a little in gaps and the gutter.
    expect(Math.abs((cellAfter ?? -1000) - (cellBefore ?? 0))).toBeLessThanOrEqual(Math.ceil(fit.cols / 4));
    const wholeAgain = panAfterZoom(box, after, fit, next, anchor);
    expect(originOf(box, fit, wholeAgain).x).toBeGreaterThanOrEqual(0);
  });
});
