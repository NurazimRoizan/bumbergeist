import type { ArenaColors, PatternKind, SpeciesStyle } from './arenaColors';
import { drawGlyph } from './glyphs';
import { cellRect, rowLabels, type ArenaLayout, type Rect } from './layout';
import { buildStrips, type Segment } from './strips';
import type { ArenaView } from './view';

/**
 * Draws the arena on a 2D canvas (requirement 7, design 8). Only draws: it never touches a store or React state, so it
 * is safe to call from an animation frame. Order: background, row addresses, tiles, strips, per-cell marks
 * (pattern, protected shell), entry glyphs, the running cell, the keyboard cursor.
 */

export interface DrawOptions {
  readonly cursor?: number | null;
  /** Below this tile size the pattern marks are left out (design 8). */
  readonly patternMinTile?: number;
  /**
   * Only the part of the layout inside this rectangle (layout coordinates) is drawn; cells outside it are skipped. A
   * zoomed arena and the magnifier are far bigger than the canvas they are drawn on.
   */
  readonly viewport?: Rect;
}

/** How long the live arena's draws took, for the performance note in the spec (read in the browser with `?darwin-debug`). */
export const arenaDrawStats = { frames: 0, totalMs: 0, maxMs: 0 };

/** Below 8 px the patterns are not drawn; species are told apart by hue and the legend (design 8). */
export const PATTERN_MIN_TILE = 8;

const radiusFor = (tile: number): number => Math.max(1, Math.round(tile * 0.28));

export const segmentRect = (layout: ArenaLayout, segment: Segment): Rect => {
  const first = cellRect(layout, segment.row * layout.cols + segment.fromCol);
  const last = cellRect(layout, segment.row * layout.cols + segment.toCol);
  return { x: first.x, y: first.y, w: last.x + last.w - first.x, h: first.h };
};

/** Whether a pattern is filled (dots, checks) or stroked (stripes, zigzag). */
const PATTERN_FILLED: Readonly<Record<PatternKind, boolean>> = { dots: true, checks: true, stripes: false, zigzag: false };

/** Adds one cell's species mark to the current path; the caller fills or strokes all of them at once. */
const addPattern = (ctx: CanvasRenderingContext2D, kind: PatternKind, rect: Rect): void => {
  const s = rect.w;
  const x = rect.x;
  const y = rect.y;
  switch (kind) {
    case 'dots':
      ctx.moveTo(x + s * 0.8, y + s * 0.68);
      ctx.arc(x + s * 0.68, y + s * 0.68, s * 0.12, 0, Math.PI * 2);
      break;
    case 'stripes':
      ctx.moveTo(x + s * 0.5, y + s * 0.86);
      ctx.lineTo(x + s * 0.86, y + s * 0.5);
      break;
    case 'checks':
      ctx.rect(x + s * 0.56, y + s * 0.56, s * 0.24, s * 0.24);
      break;
    case 'zigzag':
      ctx.moveTo(x + s * 0.48, y + s * 0.58);
      ctx.lineTo(x + s * 0.62, y + s * 0.8);
      ctx.lineTo(x + s * 0.76, y + s * 0.58);
      break;
  }
};

/** Adds the "shell" of a protected cell (a small dome in the top left corner) to the current path. */
const addShell = (ctx: CanvasRenderingContext2D, rect: Rect): void => {
  const s = rect.w;
  ctx.moveTo(rect.x + s * 0.1, rect.y + s * 0.38);
  ctx.arc(rect.x + s * 0.3, rect.y + s * 0.38, s * 0.2, Math.PI, 0);
  ctx.closePath();
};

/** A small chevron where a block continues on the next or the previous row. */
const drawContinue = (ctx: CanvasRenderingContext2D, rect: Rect, side: 'start' | 'end', color: string): void => {
  const s = rect.h;
  const x = side === 'end' ? rect.x + rect.w - s * 0.22 : rect.x + s * 0.22;
  const dir = side === 'end' ? 1 : -1;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - dir * s * 0.1, rect.y + s * 0.3);
  ctx.lineTo(x + dir * s * 0.08, rect.y + s * 0.5);
  ctx.lineTo(x - dir * s * 0.1, rect.y + s * 0.7);
  ctx.closePath();
  ctx.fill();
};

const roundedRect = (ctx: CanvasRenderingContext2D, rect: Rect, radii: number | [number, number, number, number]): void => {
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, radii);
};

export const drawArena = (ctx: CanvasRenderingContext2D, layout: ArenaLayout, view: ArenaView, colors: ArenaColors, options: DrawOptions = {}): void => {
  const { tile } = layout;
  const radius = radiusFor(tile);
  ctx.clearRect(0, 0, layout.width, layout.height);

  // What is in view: the rows of cells to walk, and a test for single rectangles.
  const vp = options.viewport;
  const rowPitch = tile + layout.rowGap;
  const firstCell = vp === undefined ? 0 : Math.max(0, Math.floor((vp.y - tile) / rowPitch)) * layout.cols;
  const endCell = vp === undefined ? view.size : Math.min(view.size, (Math.floor((vp.y + vp.h) / rowPitch) + 1) * layout.cols);
  const inView = (rect: Rect): boolean => vp === undefined || (rect.x + rect.w >= vp.x && rect.x <= vp.x + vp.w && rect.y + rect.h >= vp.y && rect.y <= vp.y + vp.h);

  // Row addresses.
  ctx.fillStyle = colors.label;
  ctx.font = `600 ${layout.labelFont}px ui-monospace, Consolas, monospace`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const label of rowLabels(layout)) if (vp === undefined || (label.y >= vp.y - tile && label.y <= vp.y + vp.h + tile && vp.x <= layout.gutter)) ctx.fillText(String(label.cell), layout.gutter - 6, label.y);

  // Free tiles and corpses, one path per color (thousands of separate fills were the slow part). Cells under a strip
  // are left out: the strip covers them. Tiny tiles (the 10,000-cell size) are plain squares.
  const occupied = new Uint8Array(view.size);
  for (const block of view.blocks) occupied.fill(1, block.origin, Math.min(view.size, block.origin + block.size));
  const square = tile < PATTERN_MIN_TILE;
  for (const [color, wanted] of [
    [colors.tile, 0],
    [colors.corpse, 1],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let cell = firstCell; cell < endCell; cell += 1) {
      if (occupied[cell] === 1 || view.corpses[cell] !== wanted) continue;
      const rect = cellRect(layout, cell);
      if (!inView(rect)) continue;
      if (square) ctx.rect(rect.x, rect.y, rect.w, rect.h);
      else ctx.roundRect(rect.x, rect.y, rect.w, rect.h, radius);
    }
    ctx.fill();
  }
  if (!square) {
    ctx.fillStyle = colors.corpseMark;
    ctx.beginPath();
    for (let cell = firstCell; cell < endCell; cell += 1) {
      if (occupied[cell] === 1 || view.corpses[cell] !== 1) continue;
      const rect = cellRect(layout, cell);
      if (!inView(rect)) continue;
      ctx.rect(rect.x + tile * 0.3, rect.y + tile * 0.46, tile * 0.4, Math.max(1, tile * 0.08));
    }
    ctx.fill();
  }

  // Strips.
  const segments = buildStrips(view.blocks, layout, view.controlId);
  for (const segment of segments) {
    const style = colors.species[segment.slot] ?? colors.species[0];
    const rect = segmentRect(layout, segment);
    if (!inView(rect)) continue;
    const r = radius * 1.4;
    roundedRect(ctx, rect, [segment.start ? r : 1, segment.end ? r : 1, segment.end ? r : 1, segment.start ? r : 1]);
    ctx.fillStyle = style.fill;
    ctx.fill();
    if (segment.hasControl) {
      ctx.strokeStyle = colors.control;
      ctx.lineWidth = Math.max(2, tile * 0.14);
      ctx.stroke();
    }
    if (tile >= PATTERN_MIN_TILE) {
      if (!segment.end) drawContinue(ctx, rect, 'end', style.mark);
      if (!segment.start) drawContinue(ctx, rect, 'start', style.mark);
    }
  }

  // Per-cell marks, one path per species and kind; then the heads.
  const patternMin = options.patternMinTile ?? PATTERN_MIN_TILE;
  if (tile >= patternMin) {
    colors.species.forEach((style, slot) => {
      const blocks = view.blocks.filter((block) => block.slot === slot && block.origin < endCell && block.origin + block.size > firstCell);
      if (blocks.length === 0) return;
      ctx.beginPath();
      for (const block of blocks) {
        for (let offset = 1; offset < block.size; offset += 1) {
          const rect = cellRect(layout, block.origin + offset);
          if (inView(rect)) addPattern(ctx, style.pattern, rect);
        }
      }
      if (PATTERN_FILLED[style.pattern]) {
        ctx.fillStyle = style.mark;
        ctx.fill();
      } else {
        ctx.strokeStyle = style.mark;
        ctx.lineWidth = Math.max(1, tile * 0.11);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      ctx.beginPath();
      for (const block of blocks) {
        for (let offset = 1; offset < block.size; offset += 1) {
          const cell = block.origin + offset;
          if (view.protectedCells[cell] === 1 && inView(cellRect(layout, cell))) addShell(ctx, cellRect(layout, cell));
        }
      }
      ctx.fillStyle = style.mark;
      ctx.fill();
    });
  }
  for (const block of view.blocks) {
    const style: SpeciesStyle = colors.species[block.slot] ?? colors.species[0];
    const head = cellRect(layout, block.origin);
    if (!inView(head)) continue;
    drawGlyph(ctx, style.glyph, style, head.x + head.w / 2, head.y + head.h / 2, tile * 0.92);
  }

  // The cell that runs next: a bright ring inside a dark one.
  if (view.pc !== null) {
    const rect = cellRect(layout, view.pc);
    ctx.lineWidth = Math.max(2, tile * 0.16);
    ctx.strokeStyle = colors.pcOuter;
    roundedRect(ctx, { x: rect.x - 1, y: rect.y - 1, w: rect.w + 2, h: rect.h + 2 }, radius + 1);
    ctx.stroke();
    ctx.lineWidth = Math.max(1.5, tile * 0.1);
    ctx.strokeStyle = colors.pcInner;
    roundedRect(ctx, { x: rect.x + 1.5, y: rect.y + 1.5, w: rect.w - 3, h: rect.h - 3 }, Math.max(1, radius - 1));
    ctx.stroke();
  }

  if (options.cursor !== undefined && options.cursor !== null && options.cursor < view.size) {
    const rect = cellRect(layout, options.cursor);
    ctx.lineWidth = Math.max(2, tile * 0.14);
    ctx.strokeStyle = colors.cursor;
    roundedRect(ctx, { x: rect.x - 3, y: rect.y - 3, w: rect.w + 6, h: rect.h + 6 }, radius + 3);
    ctx.stroke();
  }
};
