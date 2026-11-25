import { BLOCK_NAMES, CONDITION_NAMES, ISA, opInfoByName } from '../../core/darwin';
import type { Block, BlockKind, RawOperand, RawOperandKind } from '../../core/darwin';

/**
 * Words of the workshop (spec `darwin-playable`, requirement 2.3): one sentence per block, the shelf, and the
 * plain labels of the raw block's pickers. Pure, so it is unit tested.
 */

export interface ShelfEntry {
  readonly kind: BlockKind;
  readonly name: string;
  /** About four words, under the name on the tile. */
  readonly blurb: string;
  /** One sentence for the "what is this?" line. */
  readonly help: string;
}

export const SHELF: readonly ShelfEntry[] = [
  { kind: 'look', name: BLOCK_NAMES.look, blurb: 'Check the next spot', help: 'Moves your eye a few cells along the arena and asks the umpire what is there. Most other blocks react to the last look.' },
  { kind: 'if', name: BLOCK_NAMES.if, blurb: 'React to what you saw', help: 'Runs the blocks inside it only when the last look found an empty spot, a friend (your own kind) or an enemy.' },
  { kind: 'attack', name: BLOCK_NAMES.attack, blurb: 'Remove what you saw', help: 'Asks the umpire to remove the creature at the spot you last looked at. Hidden cells cannot be attacked from outside.' },
  { kind: 'copy', name: BLOCK_NAMES.copy, blurb: 'Grow into free space', help: 'If the empty space you found is big enough, claims it and copies your whole body into it. The copy runs the same brain.' },
  { kind: 'poke', name: BLOCK_NAMES.poke, blurb: 'Reach past hidden cells', help: 'Aims a few cells past the empty space you found, into whoever lives there, and attacks if it is not a friend. Then starts over.' },
  { kind: 'wait', name: BLOCK_NAMES.wait, blurb: 'Do nothing for a moment', help: 'Spends a few steps doing nothing.' },
  { kind: 'restart', name: BLOCK_NAMES.restart, blurb: 'End this turn early', help: 'Goes back to the first block now. Every brain also starts over by itself after its last block.' },
  { kind: 'raw', name: BLOCK_NAMES.raw, blurb: 'One machine instruction', help: 'For things the other blocks cannot do: one instruction of the real machine, picked from a list.' },
];

export const shelfEntry = (kind: BlockKind): ShelfEntry => SHELF.find((entry) => entry.kind === kind) ?? SHELF[0];

export const HIDE_HELP = 'Hidden cells cannot be hurt: a look at one of them hands the turn to its owner instead. The game sets how many you may hide.';

export const OPERAND_LABELS: Readonly<Record<RawOperandKind, string>> = {
  number: 'a number',
  here: 'the cell this many steps away',
  points: 'the cell that cell points to',
  cell: 'arena cell number',
  addressOf: 'the address of the cell this many steps away',
  named: 'my cell',
  pointedBy: 'the cell my cell points to',
};

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

const operandWords = (operand: RawOperand): string => {
  switch (operand.kind) {
    case 'named':
      return operand.name;
    case 'pointedBy':
      return `where ${operand.name} points`;
    case 'number':
      return `${operand.n}`;
    case 'here':
      return `${operand.n} steps away`;
    case 'points':
      return `where the cell ${operand.n} away points`;
    case 'cell':
      return `cell ${operand.n}`;
    case 'addressOf':
      return `the address ${operand.n} away`;
  }
};

/** The one-line summary of an instruction (from the instruction table). */
export const opSummary = (name: string): string => opInfoByName(name)?.summary ?? '';

export const OP_CHOICES: readonly { readonly name: string; readonly summary: string }[] = ISA.map((info) => ({ name: info.name, summary: info.summary }));

/** The block as one plain sentence, for the card, the outline and screen readers. */
export const sentence = (block: Block): string => {
  switch (block.kind) {
    case 'look':
      return `Look around, jumping ${plural(block.step, 'cell')} each time.`;
    case 'if':
      return `If ${CONDITION_NAMES[block.when]}:${block.then.length === 0 ? ' (nothing inside yet)' : ''}`;
    case 'attack':
      return 'Attack what you saw.';
    case 'copy':
      return 'Copy yourself into the empty space.';
    case 'poke':
      return `Poke ${plural(block.distance, 'cell')} deeper${block.adapt ? ', and change the distance after a poke fails' : ''}, then start over.`;
    case 'wait':
      return `Wait ${plural(block.count, 'step')}.`;
    case 'restart':
      return 'Start over.';
    case 'raw': {
      const operands = [block.a, block.b].filter((operand): operand is RawOperand => operand !== null).map(operandWords);
      return `${block.op}${operands.length === 0 ? '' : ` ${operands.join(', ')}`}: ${opSummary(block.op)}`;
    }
  }
};
