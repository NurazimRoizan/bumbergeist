import { OP, OP_NAMES, type OpName } from './types';

/**
 * The instruction table: the one place that says what each instruction takes (design 2.3).
 * The assembler checks operands against it and the machine reads the same roles.
 *
 * Roles:
 * - `value`: a number is read. Immediate is allowed; otherwise the `b` field of the cell at the effective address.
 * - `address`: an effective address is needed (a cell to read, jump to, probe, kill or claim). Immediate is not allowed.
 * - `write`: an effective address of an own cell that is written. Immediate is not allowed.
 * - `data`: stored as written, any mode (only `DAT`).
 */
export type OperandRole = 'value' | 'address' | 'write' | 'data';

export interface OpInfo {
  readonly name: OpName;
  readonly code: number;
  /** Fewest and most operands accepted. A single operand of `DAT` is its `b` field; for the others it is `a`. */
  readonly minOperands: number;
  readonly maxOperands: number;
  readonly a: OperandRole | null;
  readonly b: OperandRole | null;
  /** True for the three umpire calls. */
  readonly umpire: boolean;
  readonly summary: string;
}

const info = (
  name: OpName,
  minOperands: number,
  maxOperands: number,
  a: OperandRole | null,
  b: OperandRole | null,
  summary: string,
  umpire = false,
): OpInfo => ({ name, code: OP[name], minOperands, maxOperands, a, b, umpire, summary });

/** One entry per opcode, in opcode order. */
export const ISA: readonly OpInfo[] = [
  info('DAT', 0, 2, 'data', 'data', 'A data word. Executing it is a wild transfer.'),
  info('NOP', 0, 0, null, null, 'Does nothing.'),
  info('MOV', 2, 2, 'value', 'write', 'Copy a word (or write a number) to a cell.'),
  info('ADD', 2, 2, 'value', 'write', 'Add a number to the number in a cell.'),
  info('SUB', 2, 2, 'value', 'write', 'Subtract a number from the number in a cell.'),
  info('JMP', 1, 1, 'address', null, 'Jump.'),
  info('JZ', 2, 2, 'address', 'value', 'Jump if a number is zero.'),
  info('JNZ', 2, 2, 'address', 'value', 'Jump if a number is not zero.'),
  info('DJN', 2, 2, 'address', 'write', 'Subtract 1 from a cell, then jump if it is not zero.'),
  info('SEQ', 2, 2, 'value', 'value', 'Skip the next instruction if two numbers are equal.'),
  info('SNE', 2, 2, 'value', 'value', 'Skip the next instruction if two numbers differ.'),
  info('SLT', 2, 2, 'value', 'value', 'Skip the next instruction if the first number is less than the second.'),
  info('PROBE', 2, 2, 'address', 'write', 'Ask the umpire what is at a cell and how much free space is around it.', true),
  info('KILL', 1, 1, 'address', null, 'Ask the umpire to remove the individual at a cell.', true),
  info('CLAIM', 1, 1, 'address', null, 'Ask the umpire for a place for a new individual of your species.', true),
];

const BY_NAME = new Map<string, OpInfo>(ISA.map((entry) => [entry.name, entry]));

/** The table entry for an instruction name (case-insensitive), or undefined. */
export const opInfoByName = (name: string): OpInfo | undefined => BY_NAME.get(name.toUpperCase());

/** The table entry for an opcode number, or undefined for an unknown opcode. */
export const opInfoByCode = (code: number): OpInfo | undefined =>
  Number.isInteger(code) && code >= 0 && code < ISA.length ? ISA[code] : undefined;

export const OP_COUNT = OP_NAMES.length;
