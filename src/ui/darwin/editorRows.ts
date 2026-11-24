/**
 * Line numbers for a wrapped editor (ui-polish-spacing requirement 4.2). A long source line wraps onto several visual
 * rows, so the gutter cannot give every line the same height. The editor measures how tall each line is in a hidden
 * copy of the text (same font and width as the real box) and these helpers turn the heights into row counts.
 * Pure: no DOM.
 */

/** The source lines, split the way `lineCount` in `editorModel.ts` counts them. */
export const splitLines = (text: string): string[] => text.split(/\r\n|\r|\n/);

/** How many visual rows each source line takes: its height over the line height, at least 1. */
export const rowCounts = (heights: readonly number[], lineHeight: number): number[] =>
  heights.map((height) => (lineHeight > 0 && Number.isFinite(height) ? Math.max(1, Math.round(height / lineHeight)) : 1));

/** Whether two row-count lists are equal, so state is only set when the layout really changed. */
export const sameRows = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((rows, index) => rows === b[index]);
