import type { OpName } from '../types';

/**
 * The brain model (spec `darwin-playable`, design 3). A brain is what the player builds from blocks; the compiler
 * (`compile.ts`) turns it into the assembly text that the engine already runs. Pure TypeScript, no React or DOM.
 */

export const BLOCK_KINDS = ['look', 'if', 'attack', 'copy', 'poke', 'wait', 'restart', 'raw'] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];

export const CONDITIONS = ['empty', 'friend', 'enemy'] as const;
export type Condition = (typeof CONDITIONS)[number];

/** The data cells every brain has. A raw block may name them. */
export const CORE_CELLS = ['ptr', 'me', 'res', 'res1', 'res2'] as const;
export type CoreCell = (typeof CORE_CELLS)[number];

/** An operand of a raw block, in the player's words (design 3). The picker shows only the kinds an instruction accepts. */
export type RawOperand =
  | { readonly kind: 'number' | 'here' | 'points' | 'cell' | 'addressOf'; readonly n: number }
  | { readonly kind: 'named' | 'pointedBy'; readonly name: CoreCell };

export type RawOperandKind = RawOperand['kind'];

export type Block =
  | { readonly id: string; readonly kind: 'look'; readonly step: number }
  | { readonly id: string; readonly kind: 'if'; readonly when: Condition; readonly then: readonly Block[] }
  | { readonly id: string; readonly kind: 'attack' }
  | { readonly id: string; readonly kind: 'copy' }
  | { readonly id: string; readonly kind: 'poke'; readonly distance: number; readonly adapt: boolean }
  | { readonly id: string; readonly kind: 'wait'; readonly count: number }
  | { readonly id: string; readonly kind: 'restart' }
  | { readonly id: string; readonly kind: 'raw'; readonly op: OpName; readonly a: RawOperand | null; readonly b: RawOperand | null };

export type BlockOfKind<K extends BlockKind> = Extract<Block, { kind: K }>;

export interface Brain {
  readonly name: string;
  /** Protect the first N cells (0 up to the game's limit; cut down at compile time). */
  readonly hide: number;
  /** Runs in order, then starts over. */
  readonly steps: readonly Block[];
}

/** Limits (design 3). */
export const MAX_BLOCKS = 40;
export const MAX_DEPTH = 2;
export const MAX_BRAIN_NAME = 40;
export const MAX_HIDE = 20;
export const MAX_RAW_NUMBER = 100_000;
export const KNOBS = {
  lookStep: { min: 1, max: 20, default: 7 },
  pokeDistance: { min: 1, max: 23, default: 3 },
  waitCount: { min: 1, max: 10, default: 1 },
} as const;

/** Short plain names, used in the Code view banners and the workshop. */
export const BLOCK_NAMES: Readonly<Record<BlockKind, string>> = {
  look: 'Look around',
  if: 'If',
  attack: 'Attack',
  copy: 'Copy yourself',
  poke: 'Poke deeper',
  wait: 'Wait',
  restart: 'Start over',
  raw: 'Raw instruction',
};

export const CONDITION_NAMES: Readonly<Record<Condition, string>> = {
  empty: 'it is empty',
  friend: 'it is a friend',
  enemy: 'it is an enemy',
};

/** A function that gives a new block id each time it is called. */
export type IdMaker = () => string;

export const createIdMaker = (start = 1): IdMaker => {
  let next = start;
  return () => {
    const id = `b${next}`;
    next += 1;
    return id;
  };
};

const walk = (blocks: readonly Block[], visit: (block: Block) => void): void => {
  for (const block of blocks) {
    visit(block);
    if (block.kind === 'if') walk(block.then, visit);
  }
};

/** Calls `visit` for every block, parents before children, in order. */
export const forEachBlock = (brain: Brain, visit: (block: Block) => void): void => walk(brain.steps, visit);

export const countBlocks = (brain: Brain): number => {
  let count = 0;
  forEachBlock(brain, () => {
    count += 1;
  });
  return count;
};

/** An id maker that continues after the highest `b<number>` id already in the brain. */
export const idMakerAfter = (brain: Brain): IdMaker => {
  let highest = 0;
  forEachBlock(brain, (block) => {
    const match = /^b(\d+)$/.exec(block.id);
    if (match !== null) highest = Math.max(highest, Number(match[1]));
  });
  return createIdMaker(highest + 1);
};

/** A new block of a kind, with its default knobs. */
export const newBlock = (kind: BlockKind, makeId: IdMaker): Block => {
  const id = makeId();
  switch (kind) {
    case 'look':
      return { id, kind, step: KNOBS.lookStep.default };
    case 'if':
      return { id, kind, when: 'enemy', then: [] };
    case 'attack':
      return { id, kind };
    case 'copy':
      return { id, kind };
    case 'poke':
      return { id, kind, distance: KNOBS.pokeDistance.default, adapt: true };
    case 'wait':
      return { id, kind, count: KNOBS.waitCount.default };
    case 'restart':
      return { id, kind };
    case 'raw':
      return { id, kind, op: 'NOP', a: null, b: null };
  }
};

/** A starter brain, so the workshop is never empty: look, and attack enemies. */
export const starterBrain = (makeId: IdMaker, name = 'My creature'): Brain => ({
  name,
  hide: 6,
  steps: [
    { id: makeId(), kind: 'look', step: KNOBS.lookStep.default },
    { id: makeId(), kind: 'if', when: 'enemy', then: [{ id: makeId(), kind: 'attack' }] },
  ],
});
