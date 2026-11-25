import { opInfoByName } from '../../core/darwin';
import type { BlockMap } from '../../core/darwin';

/** Helpers of the Code view (requirement 3.1, 3.2). Pure, so they are unit tested. */

const MNEMONIC = /^(?:[A-Za-z_][A-Za-z0-9_]*:\s*)?([A-Za-z]+)\b/;

/** The instruction a line holds, or null for comments, labels and directives. */
export const lineInstruction = (line: string): string | null => {
  const code = line.split(';')[0].trim();
  if (code === '' || code.startsWith('.')) return null;
  const match = MNEMONIC.exec(code);
  return match !== null && opInfoByName(match[1]) !== undefined ? match[1].toUpperCase() : null;
};

/** The innermost block whose lines include `line` (1-based), or null. */
export const blockAtLine = (map: BlockMap, line: number): string | null => {
  let best: { blockId: string; size: number } | null = null;
  for (const range of map.lines) {
    if (line < range.from || line > range.to) continue;
    const size = range.to - range.from;
    if (best === null || size < best.size) best = { blockId: range.blockId, size };
  }
  return best?.blockId ?? null;
};
