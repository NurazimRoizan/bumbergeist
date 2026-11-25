import type { ArenaColors } from './arenaColors';
import { drawArena, segmentRect } from './draw';
import { cellRect, layoutForTile } from './layout';
import type { ArenaLayout, Rect } from './layout';
import { buildStrips } from './strips';
import type { ArenaView } from './view';
import type { Point } from './zoom';

/**
 * The two small canvases over the arena (spec `darwin-game-shell` 3.2, 3.3, design 4.2): the magnifier, which shows
 * the cells around a point about five times bigger, and the overview map, which shows the whole arena small with a
 * frame around the part on screen. They only draw: nothing here touches React or a store.
 */

/** Side of the magnifier, in CSS pixels, and how much bigger than the arena it draws. */
export const MAGNIFIER_SIZE = 160;
export const MAGNIFIER_SCALE = 5;

/** The magnifier's layout: the layout being shown, with tiles `MAGNIFIER_SCALE` times bigger. */
export const magnifierLayout = (shown: ArenaLayout): ArenaLayout => layoutForTile(shown.cells, shown.cols, shown.tile * MAGNIFIER_SCALE);

/** A point of the shown layout as the same place in the magnifier's layout (by columns and rows, so gaps and gutters scale right). */
export const magnifiedPoint = (shown: ArenaLayout, magnified: ArenaLayout, point: Point): Point => {
  const col = Math.min(shown.cols, Math.max(0, (point.x - shown.gutter) / (shown.tile + shown.gap)));
  const row = Math.min(shown.rows, Math.max(0, point.y / (shown.tile + shown.rowGap)));
  return { x: magnified.gutter + col * (magnified.tile + magnified.gap), y: row * (magnified.tile + magnified.rowGap) };
};

/** Draws the magnifier's circle: the arena around `point` (a point of the shown layout), with a ring. */
export const drawMagnifier = (
  ctx: CanvasRenderingContext2D,
  shown: ArenaLayout,
  view: ArenaView,
  colors: ArenaColors,
  point: Point,
  cursor: number | null,
): void => {
  const size = MAGNIFIER_SIZE;
  const big = magnifierLayout(shown);
  const at = magnifiedPoint(shown, big, point);
  ctx.save();
  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, size, size);
  ctx.translate(size / 2 - at.x, size / 2 - at.y);
  drawArena(ctx, big, view, colors, { cursor, viewport: { x: at.x - size / 2 - big.tile, y: at.y - size / 2 - big.tile, w: size + big.tile * 2, h: size + big.tile * 2 } });
  ctx.restore();
  ctx.save();
  ctx.lineWidth = 3;
  ctx.strokeStyle = colors.cursor;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
  ctx.stroke();
  // A small cross in the middle: the point being magnified.
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = colors.pcOuter;
  ctx.beginPath();
  ctx.moveTo(size / 2 - 6, size / 2);
  ctx.lineTo(size / 2 + 6, size / 2);
  ctx.moveTo(size / 2, size / 2 - 6);
  ctx.lineTo(size / 2, size / 2 + 6);
  ctx.stroke();
  ctx.restore();
};

/** Size of the overview map for a layout: as big as fits 160 x 100 CSS pixels, keeping the arena's shape. */
export const overviewSize = (fit: ArenaLayout): { readonly width: number; readonly height: number; readonly scale: number } => {
  const scale = Math.min(160 / fit.width, 100 / fit.height);
  return { width: Math.max(1, Math.round(fit.width * scale)), height: Math.max(1, Math.round(fit.height * scale)), scale };
};

/** Draws the whole arena small: a tile-colored ground, a rectangle for each strip, and a frame for the part on screen. */
export const drawOverview = (ctx: CanvasRenderingContext2D, fit: ArenaLayout, view: ArenaView, colors: ArenaColors, frame: Rect | null): void => {
  const { width, height, scale } = overviewSize(fit);
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, width, height);
  ctx.scale(scale, scale);
  ctx.fillStyle = colors.tile;
  // The rows: one long rectangle for each, so a 10,000-cell arena is about a hundred rectangles.
  for (let row = 0; row < fit.rows; row += 1) {
    const first = cellRect(fit, row * fit.cols);
    ctx.fillRect(first.x, first.y, fit.cols * (fit.tile + fit.gap) - fit.gap, fit.tile);
  }
  for (const segment of buildStrips(view.blocks, fit, view.controlId)) {
    const rect = segmentRect(fit, segment);
    ctx.fillStyle = (colors.species[segment.slot] ?? colors.species[0]).fill;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  }
  ctx.restore();
  if (frame !== null) {
    // The frame is drawn at map size, with a dark line under a light one so it shows on any ground.
    const x = frame.x * scale;
    const y = frame.y * scale;
    const w = Math.max(3, frame.w * scale);
    const h = Math.max(3, frame.h * scale);
    ctx.lineWidth = 3;
    ctx.strokeStyle = colors.pcOuter;
    ctx.strokeRect(x, y, w, h);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = colors.pcInner;
    ctx.strokeRect(x, y, w, h);
  }
};
