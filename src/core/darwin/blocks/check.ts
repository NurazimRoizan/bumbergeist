import { opInfoByName } from '../isa';
import type { OperandRole } from '../isa';
import { BLOCK_NAMES, CONDITIONS, KNOBS, MAX_BLOCKS, MAX_BRAIN_NAME, MAX_DEPTH, MAX_HIDE, MAX_RAW_NUMBER, CORE_CELLS, countBlocks } from './types';
import type { Block, BlockKind, Brain, Condition, IdMaker, RawOperand } from './types';

/**
 * Advice and limits for a brain (design 4.4). Errors stop compiling; warnings never do (requirement 2.5).
 * Messages are plain words for the player.
 */

export type Fix =
  /** Put the block inside an If of this kind. */
  | { readonly kind: 'wrap'; readonly blockId: string; readonly when: Condition }
  /** Add a Look block at the top of the brain. */
  | { readonly kind: 'addLook' };

export interface Problem {
  /** The block the advice is about, or null for the whole brain. */
  readonly blockId: string | null;
  readonly severity: 'error' | 'warning';
  readonly message: string;
  readonly fix?: Fix;
  /** The label of the fix button. */
  readonly fixLabel?: string;
}

export interface CheckContext {
  readonly protectedLimit: number;
}

const inRange = (value: number, min: number, max: number): boolean => Number.isInteger(value) && value >= min && value <= max;

/** Which operand kinds an instruction role accepts (mirrors the assembler's rules in `assemble.ts`). */
export const allowedOperandKinds = (role: OperandRole | null): readonly RawOperand['kind'][] => {
  switch (role) {
    case 'value':
    case 'data':
      return ['number', 'here', 'points', 'cell', 'addressOf', 'named', 'pointedBy'];
    case 'address':
    case 'write':
      return ['here', 'points', 'cell', 'named', 'pointedBy'];
    case null:
      return [];
  }
};

const operandProblem = (operand: RawOperand | null, role: OperandRole | null, where: string): string | null => {
  if (operand === null) return null;
  if (role === null) return `${where} is not used by this instruction.`;
  if (!allowedOperandKinds(role).includes(operand.kind)) return `${where} cannot be that kind of operand for this instruction.`;
  if (!('n' in operand)) return CORE_CELLS.includes(operand.name) ? null : `${where} names a cell that does not exist.`;
  const { n } = operand;
  return Math.abs(n) <= MAX_RAW_NUMBER && Number.isInteger(n) ? null : `${where} must be a whole number between -${MAX_RAW_NUMBER} and ${MAX_RAW_NUMBER}.`;
};

/** What is wrong with a raw block's operands, as plain words, or null. */
export const rawProblem = (block: Extract<Block, { kind: 'raw' }>): string | null => {
  const info = opInfoByName(block.op);
  if (info === undefined) return 'That instruction does not exist.';
  const count = (block.a === null ? 0 : 1) + (block.b === null ? 0 : 1);
  if (block.a === null && block.b !== null) return 'The second operand is filled in but the first is empty.';
  if (count < info.minOperands || count > info.maxOperands) {
    const wanted = info.minOperands === info.maxOperands ? `${info.maxOperands}` : `${info.minOperands} to ${info.maxOperands}`;
    return `${info.name} needs ${wanted} operand${info.maxOperands === 1 ? '' : 's'}, but ${count} ${count === 1 ? 'is' : 'are'} filled in.`;
  }
  return operandProblem(block.a, info.a, 'The first operand') ?? operandProblem(block.b, info.b, 'The second operand');
};

interface Walk {
  readonly problems: Problem[];
  seenLook: boolean;
  seenUmpireCall: boolean;
  ids: Set<string>;
}

const name = (block: Block): string => BLOCK_NAMES[block.kind];

const visit = (blocks: readonly Block[], ancestors: readonly Condition[], state: Walk): void => {
  for (const block of blocks) {
    if (state.ids.has(block.id)) state.problems.push({ blockId: block.id, severity: 'error', message: 'Two blocks share one id. Remove and add one of them again.' });
    state.ids.add(block.id);
    const depth = ancestors.length;
    const canWrap = depth < MAX_DEPTH;
    const needsLook = (kind: BlockKind): boolean => kind === 'if' || kind === 'attack' || kind === 'copy' || kind === 'poke';

    if (needsLook(block.kind) && !state.seenLook) {
      // An error, not a warning: without a look the umpire refuses the kill or claim and removes the species.
      state.problems.push({
        blockId: block.id,
        severity: 'error',
        message: `${name(block)} reacts to what the last look found, but nothing has looked yet. Look around first.`,
        fix: { kind: 'addLook' },
        fixLabel: 'Add Look around at the top',
      });
    }

    switch (block.kind) {
      case 'look':
        if (!inRange(block.step, KNOBS.lookStep.min, KNOBS.lookStep.max)) {
          state.problems.push({ blockId: block.id, severity: 'error', message: `Look around must jump between ${KNOBS.lookStep.min} and ${KNOBS.lookStep.max} cells.` });
        }
        state.seenLook = true;
        state.seenUmpireCall = true;
        break;
      case 'if':
        if (!CONDITIONS.includes(block.when)) state.problems.push({ blockId: block.id, severity: 'error', message: 'This If has no valid condition.' });
        if (depth >= MAX_DEPTH) {
          state.problems.push({ blockId: block.id, severity: 'error', message: `Ifs can go ${MAX_DEPTH} levels deep, no more. Move this one out.` });
        }
        visit(block.then, [...ancestors, block.when], state);
        continue;
      case 'attack':
        if (!ancestors.includes('enemy')) {
          state.problems.push({
            blockId: block.id,
            severity: 'warning',
            message: 'Attack can hit your own creatures here. Put it inside "If it is an enemy".',
            ...(canWrap ? { fix: { kind: 'wrap', blockId: block.id, when: 'enemy' } as const, fixLabel: 'Put it in If enemy' } : {}),
          });
        }
        break;
      case 'copy':
        if (!ancestors.includes('empty')) {
          state.problems.push({
            blockId: block.id,
            severity: 'warning',
            message: 'Copy yourself needs free space. Put it inside "If it is empty".',
            ...(canWrap ? { fix: { kind: 'wrap', blockId: block.id, when: 'empty' } as const, fixLabel: 'Put it in If empty' } : {}),
          });
        }
        break;
      case 'poke':
        if (!inRange(block.distance, KNOBS.pokeDistance.min, KNOBS.pokeDistance.max)) {
          state.problems.push({ blockId: block.id, severity: 'error', message: `Poke deeper must reach between ${KNOBS.pokeDistance.min} and ${KNOBS.pokeDistance.max} cells.` });
        }
        if (!ancestors.includes('empty')) {
          state.problems.push({
            blockId: block.id,
            severity: 'warning',
            message: 'Poke deeper aims past the free space it just found. Put it inside "If it is empty".',
            ...(canWrap ? { fix: { kind: 'wrap', blockId: block.id, when: 'empty' } as const, fixLabel: 'Put it in If empty' } : {}),
          });
        }
        state.seenUmpireCall = true;
        break;
      case 'wait':
        if (!inRange(block.count, KNOBS.waitCount.min, KNOBS.waitCount.max)) {
          state.problems.push({ blockId: block.id, severity: 'error', message: `Wait must last between ${KNOBS.waitCount.min} and ${KNOBS.waitCount.max} steps.` });
        }
        break;
      case 'restart':
        break;
      case 'raw': {
        const problem = rawProblem(block);
        if (problem !== null) state.problems.push({ blockId: block.id, severity: 'error', message: problem });
        const info = opInfoByName(block.op);
        if (info?.umpire === true) state.seenUmpireCall = true;
        if (info?.name === 'DAT') {
          state.problems.push({ blockId: block.id, severity: 'warning', message: 'A data word is not meant to be run: your creature is removed if it gets there. Put data after a Start over, or use another instruction.' });
        }
        break;
      }
    }
  }
};

/** Everything wrong or doubtful about a brain, errors first. */
export const check = (brain: Brain, context: CheckContext): Problem[] => {
  const state: Walk = { problems: [], seenLook: false, seenUmpireCall: false, ids: new Set() };
  const total = countBlocks(brain);
  if (total > MAX_BLOCKS) {
    state.problems.push({ blockId: null, severity: 'error', message: `A brain can hold ${MAX_BLOCKS} blocks. This one has ${total}.` });
  }
  if (brain.name.trim().length > MAX_BRAIN_NAME) {
    state.problems.push({ blockId: null, severity: 'error', message: `The name is longer than ${MAX_BRAIN_NAME} characters.` });
  }
  if (!inRange(brain.hide, 0, MAX_HIDE)) {
    state.problems.push({ blockId: null, severity: 'error', message: `Hide must be between 0 and ${MAX_HIDE} cells.` });
  } else if (brain.hide > context.protectedLimit) {
    state.problems.push({
      blockId: null,
      severity: 'warning',
      message: `This game lets a creature hide ${context.protectedLimit} cells, so only the first ${context.protectedLimit} of your ${brain.hide} will be hidden.`,
    });
  }
  visit(brain.steps, [], state);
  if (!state.seenUmpireCall) {
    state.problems.push({
      blockId: null,
      severity: 'warning',
      message: 'Your creature never looks, so it never asks the umpire anything. A creature that stays silent for 2,000 steps is removed. Add Look around.',
      fix: { kind: 'addLook' },
      fixLabel: 'Add Look around at the top',
    });
  }
  return [...state.problems.filter((p) => p.severity === 'error'), ...state.problems.filter((p) => p.severity === 'warning')];
};

export const hasErrors = (problems: readonly Problem[]): boolean => problems.some((problem) => problem.severity === 'error');

/** Applies a fix and returns the new brain. Unknown ids leave the brain as it was. */
export const applyFix = (brain: Brain, fix: Fix, makeId: IdMaker): Brain => {
  if (fix.kind === 'addLook') {
    return { ...brain, steps: [{ id: makeId(), kind: 'look', step: KNOBS.lookStep.default }, ...brain.steps] };
  }
  const wrapId = makeId();
  // Replace the target at whatever depth it sits; the new If's own child is not visited again.
  const replace = (blocks: readonly Block[]): Block[] =>
    blocks.map((block) => {
      if (block.id === fix.blockId) return { id: wrapId, kind: 'if', when: fix.when, then: [block] };
      return block.kind === 'if' ? { ...block, then: replace(block.then) } : block;
    });
  return { ...brain, steps: replace(brain.steps) };
};
