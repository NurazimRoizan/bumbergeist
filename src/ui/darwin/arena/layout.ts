/**
 * Where every cell of the arena goes on screen (darwin-1961 requirement 7.1, design 8). Pure: numbers in, numbers out.
 *
 * The arena is 1D; it is drawn left to right, top to bottom, in rows of a multiple of 10 cells, with the address of
 * each row's first cell in a gutter on the left and a visible gap between rows, so a row break never looks like
 * memory wrapping. The tile size is the largest that fits the width and (when given) the height, between `minTile`
 * and `maxTile`.
 */

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface ArenaLayout {
  readonly cells: number;
  readonly cols: number;
  readonly rows: number;
  /** Side of one tile, in CSS pixels. */
  readonly tile: number;
  /** Space between tiles in a row. */
  readonly gap: number;
  /** Space between rows (bigger than `gap`, so rows read as separate lines). */
  readonly rowGap: number;
  /** Width of the address column on the left. */
  readonly gutter: number;
  readonly labelFont: number;
  /** Address labels are drawn on every row, or every 5th when tiles are tiny. */
  readonly labelEvery: number;
  readonly width: number;
  readonly height: number;
}

export interface LayoutInput {
  readonly cells: number;
  readonly width: number;
  /** When given, the tile shrinks (down to `minTile`) until the whole arena fits this height. */
  readonly maxHeight?: number;
  readonly minTile?: number;
  readonly maxTile?: number;
}

/** 12 px up to 2,000 cells; 4 px for the 10,000-cell original size (design 8, D126). */
export const defaultMinTile = (cells: number): number => (cells > 2000 ? 4 : 12);

// Tiles under 4 px (only when the box is small and the arena big) lose the gap between tiles in a row, so 10,000 cells still fit.
const gapsFor = (tile: number): { gap: number; rowGap: number } =>
  tile >= 12 ? { gap: 2, rowGap: 6 } : tile >= 8 ? { gap: 1, rowGap: 3 } : tile >= 4 ? { gap: 1, rowGap: 2 } : { gap: 0, rowGap: 1 };

const shape = (cells: number, width: number, tile: number) => {
  const { gap, rowGap } = gapsFor(tile);
  const labelFont = Math.max(9, Math.min(12, Math.round(tile * 0.55)));
  const digits = String(Math.max(0, cells - 1)).length;
  const gutter = Math.ceil(digits * labelFont * 0.62) + 8;
  const available = Math.max(0, width - gutter);
  let cols = Math.floor((available + gap) / (tile + gap));
  cols = cols >= 10 ? cols - (cols % 10) : Math.max(1, cols);
  cols = Math.min(cols, Math.max(10, Math.ceil(cells / 10) * 10));
  const rows = Math.ceil(cells / cols);
  const height = rows * tile + Math.max(0, rows - 1) * rowGap;
  return { gap, rowGap, labelFont, gutter, cols, rows, height };
};

export const computeLayout = ({ cells, width, maxHeight, minTile = defaultMinTile(cells), maxTile = 28 }: LayoutInput): ArenaLayout => {
  const safeCells = Math.max(1, Math.floor(cells));
  // The biggest tile that (1) fills most of the width once rows are rounded to a multiple of 10, (2) fits the height
  // when asked, (3) gives at least 10 cells a row. Falls back to the smallest tile that comes closest.
  const fills = (found: ReturnType<typeof shape>, t: number): boolean => {
    const used = found.gutter + found.cols * t + Math.max(0, found.cols - 1) * found.gap;
    // A short arena that fits in one row does not need to fill the width.
    return used >= width * 0.85 || found.cols >= Math.ceil(safeCells / 10) * 10;
  };
  let tile = maxTile;
  let found = shape(safeCells, width, tile);
  while (
    tile > minTile &&
    ((maxHeight !== undefined && found.height > maxHeight) || found.cols < Math.min(10, safeCells) || !fills(found, tile))
  ) {
    tile -= 1;
    found = shape(safeCells, width, tile);
  }
  const usedWidth = found.gutter + found.cols * tile + Math.max(0, found.cols - 1) * found.gap;
  return {
    cells: safeCells,
    cols: found.cols,
    rows: found.rows,
    tile,
    gap: found.gap,
    rowGap: found.rowGap,
    gutter: found.gutter,
    labelFont: found.labelFont,
    labelEvery: tile < 10 ? 5 : 1,
    width: usedWidth,
    height: found.height,
  };
};

/**
 * The layout with the given number of columns and tile size, whatever the box: what zoom and the magnifier draw
 * (spec darwin-game-shell design 4.1). `computeLayout` picks a tile to fit a box; this one takes the tile as given.
 */
export const layoutForTile = (cells: number, cols: number, tile: number): ArenaLayout => {
  const safeCells = Math.max(1, Math.floor(cells));
  const { gap, rowGap } = gapsFor(tile);
  const labelFont = Math.max(9, Math.min(12, Math.round(tile * 0.55)));
  const digits = String(Math.max(0, safeCells - 1)).length;
  const gutter = Math.ceil(digits * labelFont * 0.62) + 8;
  const rows = Math.ceil(safeCells / cols);
  return {
    cells: safeCells,
    cols,
    rows,
    tile,
    gap,
    rowGap,
    gutter,
    labelFont,
    labelEvery: tile < 10 ? 5 : 1,
    width: gutter + cols * tile + Math.max(0, cols - 1) * gap,
    height: rows * tile + Math.max(0, rows - 1) * rowGap,
  };
};
/** Where the layout's top left corner goes inside a box that is at least as big as the layout: centered. */
export const layoutOffset = (box: { readonly width: number; readonly height: number }, layout: ArenaLayout): { readonly x: number; readonly y: number } => ({
  x: Math.max(0, Math.floor((box.width - layout.width) / 2)),
  y: Math.max(0, Math.floor((box.height - layout.height) / 2)),
});

export const cellRow = (layout: ArenaLayout, cell: number): number => Math.floor(cell / layout.cols);
export const cellCol = (layout: ArenaLayout, cell: number): number => cell % layout.cols;

export const cellRect = (layout: ArenaLayout, cell: number): Rect => ({
  x: layout.gutter + cellCol(layout, cell) * (layout.tile + layout.gap),
  y: cellRow(layout, cell) * (layout.tile + layout.rowGap),
  w: layout.tile,
  h: layout.tile,
});

/** The cell under a point (CSS pixels from the canvas corner), or null between tiles, in the gutter or outside. */
export const cellAt = (layout: ArenaLayout, x: number, y: number): number | null => {
  if (x < layout.gutter || y < 0) return null;
  const col = Math.floor((x - layout.gutter) / (layout.tile + layout.gap));
  const row = Math.floor(y / (layout.tile + layout.rowGap));
  if (col < 0 || col >= layout.cols || row < 0 || row >= layout.rows) return null;
  const inX = x - layout.gutter - col * (layout.tile + layout.gap);
  const inY = y - row * (layout.tile + layout.rowGap);
  if (inX > layout.tile || inY > layout.tile) return null;
  const cell = row * layout.cols + col;
  return cell < layout.cells ? cell : null;
};

/** The first cell of each row that gets an address label, with where to draw it. */
export const rowLabels = (layout: ArenaLayout): { readonly cell: number; readonly y: number }[] => {
  const labels: { cell: number; y: number }[] = [];
  for (let row = 0; row < layout.rows; row += layout.labelEvery) labels.push({ cell: row * layout.cols, y: row * (layout.tile + layout.rowGap) + layout.tile / 2 });
  return labels;
};
