import { opInfoByName } from '../isa';
import type { OpName } from '../types';
import { BLOCK_KINDS, CONDITIONS, CORE_CELLS, MAX_BLOCKS, MAX_BRAIN_NAME, MAX_DEPTH } from './types';
import type { Block, BlockKind, Brain, Condition, CoreCell, RawOperand } from './types';

/**
 * Reads a brain from saved or imported data (requirement 6.5). Never throws: returns null when the shape is wrong.
 * Knob values are kept as they are (the checker reports them in plain words); only the shape is checked here.
 */

/** The longest brain JSON that is read (the program text cap is 20,000). */
export const MAX_BRAIN_JSON = 8000;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isInt = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);
const RAW_NUMBER_KINDS = ['number', 'here', 'points', 'cell', 'addressOf'] as const;

const parseOperand = (value: unknown): RawOperand | null | undefined => {
  if (value === null) return null;
  if (!isRecord(value)) return undefined;
  const { kind } = value;
  if ((kind === 'named' || kind === 'pointedBy') && CORE_CELLS.includes(value.name as CoreCell)) return { kind, name: value.name as CoreCell };
  if (RAW_NUMBER_KINDS.includes(kind as (typeof RAW_NUMBER_KINDS)[number]) && isInt(value.n)) return { kind: kind as (typeof RAW_NUMBER_KINDS)[number], n: value.n };
  return undefined;
};

interface Budget {
  left: number;
}

const parseBlock = (value: unknown, depth: number, budget: Budget): Block | null => {
  if (!isRecord(value) || typeof value.id !== 'string' || value.id === '' || value.id.length > 32) return null;
  budget.left -= 1;
  if (budget.left < 0) return null;
  const id = value.id;
  const kind = value.kind as BlockKind;
  if (!BLOCK_KINDS.includes(kind)) return null;
  switch (kind) {
    case 'look':
      return isInt(value.step) ? { id, kind, step: value.step } : null;
    case 'if': {
      if (!CONDITIONS.includes(value.when as Condition) || !Array.isArray(value.then) || depth >= MAX_DEPTH + 1) return null;
      const then = parseBlocks(value.then, depth + 1, budget);
      return then === null ? null : { id, kind, when: value.when as Condition, then };
    }
    case 'attack':
    case 'copy':
    case 'restart':
      return { id, kind };
    case 'poke':
      return isInt(value.distance) && typeof value.adapt === 'boolean' ? { id, kind, distance: value.distance, adapt: value.adapt } : null;
    case 'wait':
      return isInt(value.count) ? { id, kind, count: value.count } : null;
    case 'raw': {
      if (typeof value.op !== 'string' || opInfoByName(value.op) === undefined) return null;
      const a = parseOperand(value.a);
      const b = parseOperand(value.b);
      if (a === undefined || b === undefined) return null;
      return { id, kind, op: value.op.toUpperCase() as OpName, a, b };
    }
  }
};

const parseBlocks = (values: readonly unknown[], depth: number, budget: Budget): Block[] | null => {
  const blocks: Block[] = [];
  for (const value of values) {
    const block = parseBlock(value, depth, budget);
    if (block === null) return null;
    blocks.push(block);
  }
  return blocks;
};

export const parseBrain = (value: unknown): Brain | null => {
  if (!isRecord(value) || typeof value.name !== 'string' || !isInt(value.hide) || !Array.isArray(value.steps)) return null;
  const steps = parseBlocks(value.steps, 0, { left: MAX_BLOCKS * 2 });
  if (steps === null) return null;
  return { name: value.name.slice(0, MAX_BRAIN_NAME), hide: value.hide, steps };
};

/** A brain from JSON text (import), or null. */
export const parseBrainJson = (text: string): Brain | null => {
  if (text.length > MAX_BRAIN_JSON) return null;
  try {
    return parseBrain(JSON.parse(text) as unknown);
  } catch {
    return null;
  }
};
