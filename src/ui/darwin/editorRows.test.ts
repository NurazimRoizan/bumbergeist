import { describe, expect, it } from 'vitest';
import { lineCount } from './editorModel';
import { rowCounts, sameRows, splitLines } from './editorRows';

describe('rowCounts', () => {
  it('turns heights into rows of the line height', () => {
    expect(rowCounts([21, 42, 63], 21)).toEqual([1, 2, 3]);
  });

  it('rounds a fractional height (sub-pixel layout) to the nearest row', () => {
    expect(rowCounts([20.9, 41.6, 63.4], 21)).toEqual([1, 2, 3]);
  });

  it('gives an empty or collapsed line one row', () => {
    expect(rowCounts([0, -5, 0.4], 21)).toEqual([1, 1, 1]);
  });

  it('gives one row for every line when the height is unusable', () => {
    expect(rowCounts([42, Number.NaN, Infinity], 21)).toEqual([2, 1, 1]);
    expect(rowCounts([42, 63], 0)).toEqual([1, 1]);
  });

  it('keeps one entry per line, including none', () => {
    expect(rowCounts([], 21)).toEqual([]);
    expect(rowCounts([21, 21, 21, 21], 21)).toHaveLength(4);
  });
});

describe('sameRows', () => {
  it('is true for equal lists and false for any difference', () => {
    expect(sameRows([1, 2, 1], [1, 2, 1])).toBe(true);
    expect(sameRows([1, 2, 1], [1, 3, 1])).toBe(false);
    expect(sameRows([1, 2], [1, 2, 1])).toBe(false);
    expect(sameRows([], [])).toBe(true);
  });
});

describe('splitLines', () => {
  it('splits the way the editor counts lines, so the gutter and the mirror agree', () => {
    for (const text of ['', 'a', 'a\nb', 'a\r\nb\rc\n', '\n\n']) expect(splitLines(text)).toHaveLength(lineCount(text));
  });

  it('keeps empty lines', () => {
    expect(splitLines('a\n\nb')).toEqual(['a', '', 'b']);
  });
});
