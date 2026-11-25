import { cellAt, cellRect, layoutForTile } from './layout';
import type { ArenaLayout, Rect } from './layout';

/**
 * Zoom and pan of the arena (spec `darwin-game-shell` requirement 3, design 4.1). Pure: numbers in, numbers out, so
 * it is unit tested and the canvas code only calls it.
 *
 * The "fit" layout shows the whole arena in its box. A zoomed layout has the same rows and columns with bigger tiles
 * (`zoomedLayout`), drawn through a translation: `pan` is the point of that layout shown at the box's top left corner.
 * On an axis where the layout is smaller than the box it is centered instead, and pan does not matter.
 */

export interface Box {
  readonly width: number;
  readonly height: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 8;

/** Below this tile size (in CSS pixels) the magnifier is on by default: cells are too small to tell apart. */
export const MAGNIFIER_AUTO_TILE = 8;

export const clampZoom = (zoom: number): number => (Number.isFinite(zoom) ? Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom * 4) / 4)) : MIN_ZOOM);

/** The level after the + or - button: about one and a half times more or less, in steps of a quarter. */
export const stepZoom = (zoom: number, direction: 1 | -1): number => {
  const next = clampZoom(direction === 1 ? zoom * 1.5 : zoom / 1.5);
  // Always move at least one step, unless already at an end.
  if (next === zoom) return clampZoom(zoom + direction * 0.25);
  return next;
};

/** The same rows and columns as `fit`, with tiles `zoom` times bigger. At 1 it is `fit` itself. */
export const zoomedLayout = (fit: ArenaLayout, zoom: number): ArenaLayout => (zoom <= 1 ? fit : layoutForTile(fit.cells, fit.cols, fit.tile * zoom));

/** Whether the magnifier shows on a mouse: when the player turned it on, or by default while the tiles are tiny. */
export const magnifierOn = (setting: 'auto' | 'on' | 'off', tile: number): boolean => setting === 'on' || (setting === 'auto' && tile < MAGNIFIER_AUTO_TILE);

const range = (layoutSize: number, boxSize: number): number => Math.max(0, layoutSize - boxSize);

/** Keeps a pan inside the layout. */
export const clampPan = (box: Box, layout: ArenaLayout, pan: Point): Point => ({
  x: Math.min(range(layout.width, box.width), Math.max(0, pan.x)),
  y: Math.min(range(layout.height, box.height), Math.max(0, pan.y)),
});

/** Where the layout's top left corner is in the box: centered on an axis it fits in, else shifted by the pan. */
export const originOf = (box: Box, layout: ArenaLayout, pan: Point): Point => {
  const at = clampPan(box, layout, pan);
  return {
    x: layout.width <= box.width ? Math.floor((box.width - layout.width) / 2) : -at.x,
    y: layout.height <= box.height ? Math.floor((box.height - layout.height) / 2) : -at.y,
  };
};

/** A point in the box (CSS pixels from its corner) as a point of the layout. */
export const boxToLayout = (box: Box, layout: ArenaLayout, pan: Point, point: Point): Point => {
  const origin = originOf(box, layout, pan);
  return { x: point.x - origin.x, y: point.y - origin.y };
};

/** The cell under a point of the box, or null between tiles, in the gutter or outside. */
export const cellAtPoint = (box: Box, layout: ArenaLayout, pan: Point, point: Point): number | null => {
  const at = boxToLayout(box, layout, pan, point);
  return cellAt(layout, at.x, at.y);
};

/** The part of the layout that shows in the box, in layout coordinates. */
export const viewRect = (box: Box, layout: ArenaLayout, pan: Point): Rect => {
  const origin = originOf(box, layout, pan);
  return {
    x: Math.max(0, -origin.x),
    y: Math.max(0, -origin.y),
    w: Math.min(layout.width, box.width),
    h: Math.min(layout.height, box.height),
  };
};

/** The pan that puts a point of the layout in the middle of the box (as far as the layout allows). */
export const panToCenter = (box: Box, layout: ArenaLayout, point: Point): Point => clampPan(box, layout, { x: point.x - box.width / 2, y: point.y - box.height / 2 });

export const panToCell = (box: Box, layout: ArenaLayout, cell: number): Point => {
  const rect = cellRect(layout, cell);
  return panToCenter(box, layout, { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 });
};

/** The smallest move of the pan that shows the cell with `margin` pixels around it; no move if it already shows. */
export const keepCellVisible = (box: Box, layout: ArenaLayout, pan: Point, cell: number, margin = 24): Point => {
  const at = clampPan(box, layout, pan);
  const rect = cellRect(layout, cell);
  const pad = Math.min(margin, Math.max(0, (Math.min(box.width, box.height) - rect.w) / 2));
  let { x, y } = at;
  if (rect.x - pad < x) x = rect.x - pad;
  else if (rect.x + rect.w + pad > x + box.width) x = rect.x + rect.w + pad - box.width;
  if (rect.y - pad < y) y = rect.y - pad;
  else if (rect.y + rect.h + pad > y + box.height) y = rect.y + rect.h + pad - box.height;
  return clampPan(box, layout, { x, y });
};

/**
 * The pan after the zoom changed from `before` to `after`, so the part of the arena under `anchor` (a point of the
 * box) stays under it. Uses the share of the layout's width and height the anchor was at.
 */
export const panAfterZoom = (box: Box, before: ArenaLayout, after: ArenaLayout, pan: Point, anchor: Point): Point => {
  const was = boxToLayout(box, before, pan, anchor);
  const share = { x: Math.min(1, Math.max(0, was.x / before.width)), y: Math.min(1, Math.max(0, was.y / before.height)) };
  return clampPan(box, after, { x: share.x * after.width - anchor.x, y: share.y * after.height - anchor.y });
};
