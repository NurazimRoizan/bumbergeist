import type { GlyphKind, SpeciesStyle } from './arenaColors';

/**
 * The four species heads, drawn flat on the entry cell of every individual (requirement 7.2): ghost and
 * jack-o'-lantern in Spooky Toybox, duck and crab in Bath Time. They are simple shapes as data, in a box from
 * -50 to 50, so they can be checked in tests and redrawn at any size. The owner may replace them later
 * (docs/assets-required.md).
 */
export type GlyphRole = 'fill' | 'accent' | 'mark';

export type GlyphShape =
  | { readonly kind: 'path'; readonly d: string; readonly fill?: GlyphRole; readonly stroke?: GlyphRole }
  | { readonly kind: 'circle'; readonly cx: number; readonly cy: number; readonly r: number; readonly fill?: GlyphRole; readonly stroke?: GlyphRole }
  | {
      readonly kind: 'ellipse';
      readonly cx: number;
      readonly cy: number;
      readonly rx: number;
      readonly ry: number;
      readonly fill?: GlyphRole;
      readonly stroke?: GlyphRole;
    };

export const GLYPH_STROKE = 6;

export const GLYPHS: Readonly<Record<GlyphKind, readonly GlyphShape[]>> = {
  ghost: [
    {
      kind: 'path',
      d: 'M-34 40 V-8 C-34 -44 -20 -48 0 -48 C20 -48 34 -44 34 -8 V40 Q28 48 22 40 Q16 32 11 40 Q5 48 0 40 Q-5 32 -11 40 Q-16 48 -22 40 Q-28 32 -34 40 Z',
      fill: 'fill',
      stroke: 'mark',
    },
    { kind: 'path', d: 'M-23 -12 Q-17 -21 -11 -12', stroke: 'mark' },
    { kind: 'path', d: 'M11 -12 Q17 -21 23 -12', stroke: 'mark' },
    { kind: 'circle', cx: -22, cy: 0, r: 5, fill: 'accent' },
    { kind: 'circle', cx: 22, cy: 0, r: 5, fill: 'accent' },
    { kind: 'path', d: 'M-9 -2 Q0 16 9 -2 Z', fill: 'mark' },
  ],
  pumpkin: [
    { kind: 'path', d: 'M-4 -28 L-2 -44 Q5 -48 9 -41 L4 -28 Z', fill: 'accent', stroke: 'mark' },
    { kind: 'ellipse', cx: -18, cy: 8, rx: 24, ry: 30, fill: 'fill', stroke: 'mark' },
    { kind: 'ellipse', cx: 18, cy: 8, rx: 24, ry: 30, fill: 'fill', stroke: 'mark' },
    { kind: 'ellipse', cx: 0, cy: 6, rx: 22, ry: 34, fill: 'fill', stroke: 'mark' },
    { kind: 'path', d: 'M-20 0 L-8 0 L-14 -11 Z', fill: 'mark' },
    { kind: 'path', d: 'M8 0 L20 0 L14 -11 Z', fill: 'mark' },
    { kind: 'path', d: 'M-17 13 Q0 30 17 13 Q0 21 -17 13 Z', fill: 'mark' },
  ],
  duck: [
    { kind: 'circle', cx: 2, cy: 18, r: 30, fill: 'fill', stroke: 'mark' },
    { kind: 'circle', cx: -4, cy: -20, r: 22, fill: 'fill', stroke: 'mark' },
    { kind: 'ellipse', cx: 18, cy: -14, rx: 14, ry: 7, fill: 'accent', stroke: 'mark' },
    { kind: 'circle', cx: -2, cy: -26, r: 4.5, fill: 'mark' },
    { kind: 'path', d: 'M-14 16 Q2 30 20 12', stroke: 'mark' },
  ],
  crab: [
    { kind: 'path', d: 'M-26 6 L-40 -12 M26 6 L40 -12', stroke: 'mark' },
    { kind: 'circle', cx: -38, cy: -22, r: 11, fill: 'fill', stroke: 'mark' },
    { kind: 'circle', cx: 38, cy: -22, r: 11, fill: 'fill', stroke: 'mark' },
    { kind: 'path', d: 'M-44 -28 L-36 -21 M44 -28 L36 -21', stroke: 'mark' },
    { kind: 'path', d: 'M-28 18 L-44 30 M-24 26 L-36 40 M28 18 L44 30 M24 26 L36 40', stroke: 'mark' },
    { kind: 'path', d: 'M-10 -6 L-10 -22 M10 -6 L10 -22', stroke: 'mark' },
    { kind: 'circle', cx: -10, cy: -25, r: 6, fill: 'accent', stroke: 'mark' },
    { kind: 'circle', cx: 10, cy: -25, r: 6, fill: 'accent', stroke: 'mark' },
    { kind: 'ellipse', cx: 0, cy: 12, rx: 32, ry: 20, fill: 'fill', stroke: 'mark' },
    { kind: 'path', d: 'M-10 14 Q0 22 10 14', stroke: 'mark' },
  ],
  dot: [{ kind: 'circle', cx: 0, cy: 0, r: 22, fill: 'mark' }],
};

/** Below this tile size a glyph is a plain dot (design 8). */
export const GLYPH_MIN_TILE = 14;

const colorOf = (style: SpeciesStyle, role: GlyphRole): string => (role === 'fill' ? style.glyphFill : role === 'accent' ? style.glyphAccent : style.mark);

/** Draws a glyph centred at (x, y) with the given width. */
export const drawGlyph = (ctx: CanvasRenderingContext2D, kind: GlyphKind, style: SpeciesStyle, x: number, y: number, size: number): void => {
  const shapes = GLYPHS[size < GLYPH_MIN_TILE ? 'dot' : kind];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  ctx.lineWidth = GLYPH_STROKE;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const shape of shapes) {
    let path: Path2D;
    if (shape.kind === 'path') path = new Path2D(shape.d);
    else {
      path = new Path2D();
      if (shape.kind === 'circle') path.arc(shape.cx, shape.cy, shape.r, 0, Math.PI * 2);
      else path.ellipse(shape.cx, shape.cy, shape.rx, shape.ry, 0, 0, Math.PI * 2);
    }
    if (shape.fill !== undefined) {
      ctx.fillStyle = colorOf(style, shape.fill);
      ctx.fill(path);
    }
    if (shape.stroke !== undefined) {
      ctx.strokeStyle = colorOf(style, shape.stroke);
      ctx.stroke(path);
    }
  }
  ctx.restore();
};
