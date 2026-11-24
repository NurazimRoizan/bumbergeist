import type { AssembleError, AssembleResult } from '../../core/darwin';

/** Pure helpers for the program editor (darwin-1961 requirement 8.1, task 6.1). */

/** The status line under the editor: "Size 31 of 100, entry 4, 12 of 20 protected." */
export const statusText = (result: AssembleResult, protectedLimit: number, cap: number): string => {
  if (!result.ok) return `${result.errors.length === 1 ? '1 problem' : `${result.errors.length} problems`} to fix before this program can play.`;
  const { size, entry, protectedOffsets } = result.species;
  return `Size ${size} of ${cap}, entry ${entry}, ${protectedOffsets.length} of ${protectedLimit} protected.`;
};

export const lineCount = (text: string): number => text.split(/\r\n|\r|\n/).length;

/** The first error on each line, by 1-based line number, for the gutter markers. */
export const errorsByLine = (errors: readonly AssembleError[]): ReadonlyMap<number, AssembleError> => {
  const map = new Map<number, AssembleError>();
  for (const error of errors) if (!map.has(error.line)) map.set(error.line, error);
  return map;
};

/** Where line `line` (1-based) starts and ends in the text, to select it from the error list. */
export const lineRange = (text: string, line: number): { readonly start: number; readonly end: number } => {
  let start = 0;
  for (let current = 1; current < line; current += 1) {
    const next = text.indexOf('\n', start);
    if (next === -1) return { start: text.length, end: text.length };
    start = next + 1;
  }
  const end = text.indexOf('\n', start);
  return { start, end: end === -1 ? text.length : end };
};

/** Types a tab at the selection (replacing it), returning the new text and caret. */
export const insertTab = (text: string, selectionStart: number, selectionEnd: number): { readonly text: string; readonly caret: number } => ({
  text: `${text.slice(0, selectionStart)}\t${text.slice(selectionEnd)}`,
  caret: selectionStart + 1,
});

/** True when the editor holds changes that are not saved. */
export const isDirty = (text: string, savedText: string, name: string, savedName: string): boolean => text !== savedText || name.trim() !== savedName.trim();
