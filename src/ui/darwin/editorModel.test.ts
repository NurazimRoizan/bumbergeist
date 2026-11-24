import { describe, expect, it } from 'vitest';
import { assemble } from '../../core/darwin';
import { errorsByLine, insertTab, isDirty, lineCount, lineRange, statusText } from './editorModel';

describe('editor helpers', () => {
  it('writes the status line for a good program and for one with problems', () => {
    expect(statusText(assemble('.entry 1\n.protect 0\nNOP\nNOP'), 20, 100)).toBe('Size 2 of 100, entry 1, 1 of 20 protected.');
    expect(statusText(assemble('MVO 1, 2'), 20, 100)).toBe('2 problems to fix before this program can play.');
    expect(statusText(assemble('NOP\nMVO 1, 2'), 20, 100)).toBe('1 problem to fix before this program can play.');
  });

  it('counts lines and keeps the first error of each line for the gutter', () => {
    expect(lineCount('a\nb\r\nc')).toBe(3);
    expect(lineCount('')).toBe(1);
    const result = assemble('NOP\nMVO 1, 2\nJMP #1\nJMP nowhere');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const marks = errorsByLine(result.errors);
    expect([...marks.keys()]).toEqual([2, 3, 4]);
    expect(marks.get(2)?.message).toMatch(/MVO/);
  });

  it('finds where a line starts and ends, also past the end of the text', () => {
    const text = 'first\nsecond\nthird';
    expect(lineRange(text, 1)).toEqual({ start: 0, end: 5 });
    expect(lineRange(text, 2)).toEqual({ start: 6, end: 12 });
    expect(lineRange(text, 3)).toEqual({ start: 13, end: 18 });
    expect(lineRange(text, 9)).toEqual({ start: 18, end: 18 });
  });

  it('types a tab over the selection', () => {
    expect(insertTab('abcd', 1, 3)).toEqual({ text: 'a\td', caret: 2 });
    expect(insertTab('', 0, 0)).toEqual({ text: '\t', caret: 1 });
  });

  it('tells unsaved changes in the text or the name', () => {
    expect(isDirty('NOP', 'NOP', 'A', 'A')).toBe(false);
    expect(isDirty('NOP', 'NOP', 'A ', 'A')).toBe(false);
    expect(isDirty('NOP\n', 'NOP', 'A', 'A')).toBe(true);
    expect(isDirty('NOP', 'NOP', 'B', 'A')).toBe(true);
  });
});
