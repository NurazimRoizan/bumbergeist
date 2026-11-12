import { stepCell } from '../address';
import { occupy, vacate } from '../state';
import type { RuleFn } from './types';

/**
 * Rocket Hop: the head steps one tile in the slot's direction (the board is a
 * torus, so it wraps at the edges) and every other segment moves into the cell
 * of the segment in front of it. The tail's old cell becomes empty and the body
 * length never changes. If the target cell is occupied by anything, including
 * the Critter's own body, nothing moves. The turn ends either way.
 */
export const executeSlide: RuleFn = (state, critter, slot) => {
  const head = critter.bodyCells[0] ?? 0;
  const target = stepCell(head, slot.direction, 1);
  const blocked = state.board[target]?.occupantCritterId !== null;

  if (blocked) {
    return {
      turnEnds: true,
      effect: {
        type: 'SLIDE',
        critterId: critter.id,
        moved: false,
        cells: [...critter.bodyCells],
        direction: slot.direction,
        vacated: null,
      },
    };
  }

  const vacated = critter.bodyCells[critter.bodyCells.length - 1] ?? head;
  vacate(state.board, [vacated]);
  critter.bodyCells = [target, ...critter.bodyCells.slice(0, -1)];
  occupy(state.board, critter); // rewrites isHead: the old head cell is now a body segment

  return {
    turnEnds: true,
    effect: {
      type: 'SLIDE',
      critterId: critter.id,
      moved: true,
      cells: [...critter.bodyCells],
      direction: slot.direction,
      vacated,
    },
  };
};
