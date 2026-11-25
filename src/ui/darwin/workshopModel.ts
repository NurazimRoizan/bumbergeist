import { BLOCK_NAMES, CONDITION_NAMES, ISA, opInfoByName } from '../../core/darwin';
import type { Block, BlockKind, Brain, RawOperand, RawOperandKind } from '../../core/darwin';

/**
 * Words of the workshop (spec `darwin-playable`, requirement 2.3): one sentence per block, the shelf, and the
 * plain labels of the raw block's pickers. Pure, so it is unit tested.
 */

export interface ShelfEntry {
  readonly kind: BlockKind;
  readonly name: string;
  /** One word, for the tile in the tray (the full name stays in labels, tips and the block's help). */
  readonly short: string;
  /** About four words, under the name on the tile. */
  readonly blurb: string;
  /** One short sentence for the "what is this?" line. */
  readonly help: string;
  /** The rest of the explanation, behind a "More" toggle; null when the sentence says it all. */
  readonly more: string | null;
}

export const SHELF: readonly ShelfEntry[] = [
  { kind: 'look', name: BLOCK_NAMES.look, short: 'Look', blurb: 'Check the next spot', help: 'Looks a few cells ahead and asks what is there.', more: 'Moves your eye along the arena and asks the umpire what is there. Most other blocks react to the last look.' },
  { kind: 'if', name: BLOCK_NAMES.if, short: 'If', blurb: 'React to what you saw', help: 'Runs the blocks inside it only for an empty spot, a friend or an enemy.', more: 'It checks what the last look found. A friend is your own kind.' },
  { kind: 'attack', name: BLOCK_NAMES.attack, short: 'Attack', blurb: 'Remove what you saw', help: 'Removes the creature you last looked at.', more: 'It asks the umpire to remove the creature at the spot you last looked at. Hidden cells cannot be attacked from outside.' },
  { kind: 'copy', name: BLOCK_NAMES.copy, short: 'Copy', blurb: 'Grow into free space', help: 'Copies your whole body into the empty space you found.', more: 'It only works if the space is big enough. The copy runs the same brain.' },
  { kind: 'poke', name: BLOCK_NAMES.poke, short: 'Poke', blurb: 'Reach past hidden cells', help: 'Attacks past the empty space you found, then starts over.', more: 'It aims a few cells past the empty space, into whoever lives there, and attacks if it is not a friend.' },
  { kind: 'wait', name: BLOCK_NAMES.wait, short: 'Wait', blurb: 'Do nothing for a moment', help: 'Spends a few steps doing nothing.', more: null },
  { kind: 'restart', name: BLOCK_NAMES.restart, short: 'Restart', blurb: 'End this turn early', help: 'Goes back to the first block now.', more: 'Every brain also starts over by itself after its last block.' },
  { kind: 'raw', name: BLOCK_NAMES.raw, short: 'Raw', blurb: 'One machine instruction', help: 'One instruction of the real machine, picked from a list.', more: 'For things the other blocks cannot do.' },
];

export const shelfEntry = (kind: BlockKind): ShelfEntry => SHELF.find((entry) => entry.kind === kind) ?? SHELF[0];

export const HIDE_HELP = 'Hidden cells cannot be hurt.';

/** The rest of the hiding rule, behind a "More" toggle. */
export const HIDE_MORE = 'A look at a hidden cell hands the turn to its owner instead. The game sets how many you may hide.';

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

/** Every kind of block in the brain, the ones inside an If included. */
export const kindsInBrain = (brain: Brain): ReadonlySet<BlockKind> => {
  const kinds = new Set<BlockKind>();
  const visit = (blocks: readonly Block[]): void => {
    for (const block of blocks) {
      kinds.add(block.kind);
      if (block.kind === 'if') visit(block.then);
    }
  };
  visit(brain.steps);
  return kinds;
};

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
