import type { ArenaLayout } from './layout';

/**
 * Individuals as strips of tiles (requirement 7.2). A block that crosses a row break is split into one segment per
 * row; the inner ends get a small "continues" chevron instead of a rounded cap, so the two halves read as one block.
 */
export interface Block {
  readonly id: number;
  /** Species slot, 0 to 3. */
  readonly slot: number;
  readonly origin: number;
  readonly size: number;
}

export interface Segment {
  readonly id: number;
  readonly slot: number;
  readonly row: number;
  readonly fromCol: number;
  /** Inclusive. */
  readonly toCol: number;
  /** True at the block's first cell (a rounded start cap). */
  readonly start: boolean;
  /** True at the block's last cell (a rounded end cap). */
  readonly end: boolean;
  readonly hasControl: boolean;
}

export const buildStrips = (blocks: readonly Block[], layout: ArenaLayout, controlId: number | null): Segment[] => {
  const segments: Segment[] = [];
  for (const block of blocks) {
    const last = block.origin + block.size - 1;
    let cell = block.origin;
    while (cell <= last) {
      const row = Math.floor(cell / layout.cols);
      const rowEnd = Math.min(last, (row + 1) * layout.cols - 1);
      segments.push({
        id: block.id,
        slot: block.slot,
        row,
        fromCol: cell % layout.cols,
        toCol: rowEnd % layout.cols,
        start: cell === block.origin,
        end: rowEnd === last,
        hasControl: block.id === controlId,
      });
      cell = rowEnd + 1;
    }
  }
  return segments;
};
