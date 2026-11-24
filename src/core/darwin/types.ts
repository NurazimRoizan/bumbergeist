/**
 * Types of the Darwin 1961 engine (spec `darwin-1961`, design section 2 and 3).
 * Pure TypeScript: no React, Three.js or DOM. Nothing here imports from the rest of `src/core`.
 */

/** Instruction names, in opcode order. A word stores the index in this list. */
export const OP_NAMES = [
  'DAT',
  'NOP',
  'MOV',
  'ADD',
  'SUB',
  'JMP',
  'JZ',
  'JNZ',
  'DJN',
  'SEQ',
  'SNE',
  'SLT',
  'PROBE',
  'KILL',
  'CLAIM',
] as const;

export type OpName = (typeof OP_NAMES)[number];

/** Opcode numbers by name (`OP.MOV` is the number stored in a word). */
export const OP = {
  DAT: 0,
  NOP: 1,
  MOV: 2,
  ADD: 3,
  SUB: 4,
  JMP: 5,
  JZ: 6,
  JNZ: 7,
  DJN: 8,
  SEQ: 9,
  SNE: 10,
  SLT: 11,
  PROBE: 12,
  KILL: 13,
  CLAIM: 14,
} as const satisfies Record<OpName, number>;

/** Operand modes (design 2.2). The source syntax is `#n`, `n`, `@n`, `=n` and `&n`. */
export const MODE = {
  IMMEDIATE: 0,
  RELATIVE: 1,
  INDIRECT: 2,
  ABSOLUTE: 3,
  /** Where a number is read, the absolute address of the cell at pc + n instead of its contents. */
  ADDRESS: 4,
} as const;

export type Mode = (typeof MODE)[keyof typeof MODE];

/** The source prefix of each mode, indexed by mode number. */
export const MODE_PREFIX: readonly string[] = ['#', '', '@', '=', '&'];

/** One cell of the arena. Numbers live in `b` by convention. */
export interface Word {
  readonly op: number;
  readonly aMode: number;
  readonly a: number;
  readonly bMode: number;
  readonly b: number;
}

/** An empty cell: `DAT #0, #0`. Executing it is a wild transfer. */
export const EMPTY_WORD: Word = Object.freeze({
  op: OP.DAT,
  aMode: MODE.IMMEDIATE,
  a: 0,
  bMode: MODE.IMMEDIATE,
  b: 0,
});

/** A species as the assembler produces it (requirement 2.5). The game assigns the number 1 to M by slot. */
export interface Species {
  readonly name: string;
  /** S: the number of words, and so the number of cells every individual occupies. */
  readonly size: number;
  /** O: the offset of the entry point, below `size`. */
  readonly entry: number;
  /** Protected offsets, each below `size`, sorted, no duplicates. */
  readonly protectedOffsets: readonly number[];
  readonly words: readonly Word[];
  readonly source: string;
}

/** Limits and defaults (requirements 3 and 5). */
export const DEFAULT_ARENA_SIZE = 1000;
export const ARENA_SIZES: readonly number[] = [400, 700, 1000, 1500, 2000, 10000];
export const PROTECTED_LIMITS: readonly number[] = [20, 10, 5, 0];
export const DEFAULT_PROTECTED_LIMIT = 20;
export const DEFAULT_TIME_LIMIT = 2_000_000;
export const TIME_LIMITS: readonly number[] = [100_000, 500_000, 2_000_000, 10_000_000];
export const DEFAULT_LOOP_LIMIT = 2000;
/** The paper's cap on S is 2000 for an arena of about 10,000; scaled to A / 10 (requirement 3.2). */
export const sizeCap = (arenaSize: number): number => Math.min(2000, Math.floor(arenaSize / 10));

/** Everything that decides a game. The same config always gives the same game (requirement 3.5). */
export interface GameConfig {
  /** One to four species; species number is the index + 1. */
  readonly species: readonly Species[];
  readonly arenaSize: number;
  readonly protectedLimit: number;
  /** Instructions executed before time runs out. */
  readonly timeLimit: number;
  /** Instructions in one stretch of control with no umpire call before a species is exterminated. */
  readonly loopLimit: number;
  readonly seed: number;
}

export type ViolationKind =
  | 'address-out-of-arena'
  | 'write-outside-own-cells'
  | 'executed-data'
  | 'pc-outside-block'
  | 'kill-without-probe'
  | 'claim-without-probe'
  | 'claim-not-free'
  | 'claim-out-of-probed-space'
  | 'wild-loop'
  | 'bad-operand'
  | 'bad-result-cells';

/** Why a species was exterminated (design 3.6). */
export interface Violation {
  readonly kind: ViolationKind;
  /** The individual that did it (an index into the game's individuals). */
  readonly individual: number;
  readonly species: number;
  readonly pc: number;
  readonly op: OpName | null;
  readonly address: number | null;
  readonly detail: string;
}

export type EndReason = 'last-species' | 'time-out' | 'no-individuals';

export interface GameResult {
  readonly reason: EndReason;
  /** Species number, or `'draw'`. */
  readonly winner: number | 'draw';
  readonly t: number;
}

export type ControlReason = 'start' | 'protected-probe' | 'death' | 'extermination';

/** The events the log shows (design 5). `probe` events are only recorded when asked for. */
export type GameEvent =
  | { readonly t: number; readonly kind: 'probe'; readonly individual: number; readonly species: number; readonly loc: number; readonly hisno: number }
  | {
      readonly t: number;
      readonly kind: 'kill';
      readonly individual: number;
      readonly species: number;
      readonly victim: number;
      readonly victimSpecies: number;
      readonly loc: number;
    }
  | {
      readonly t: number;
      readonly kind: 'claim';
      readonly individual: number;
      readonly species: number;
      readonly child: number;
      readonly origin: number;
    }
  | {
      readonly t: number;
      readonly kind: 'control';
      readonly from: number | null;
      readonly to: number;
      readonly loc: number | null;
      readonly reason: ControlReason;
    }
  | { readonly t: number; readonly kind: 'exterminated'; readonly species: number; readonly violation: Violation }
  | { readonly t: number; readonly kind: 'end'; readonly result: GameResult };

export type GameEventKind = GameEvent['kind'];
