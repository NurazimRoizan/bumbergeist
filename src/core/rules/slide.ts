import { stepCell } from '../address';
import { occupy, vacate } from '../state';
import type { Critter, Direction, SimulationState } from '../types';
import type { RuleFn, RuleOutcome } from './types';

/**
 * One snake step: the head moves one tile in `direction` (the board is a torus, so
 * it wraps at the edges) and every other segment moves into the cell of the segment
 * in front of it. The tail's old cell becomes empty and the body length never
 * changes. If the target cell is occupied by anything, including the Critter's own
 * body, nothing moves. The turn ends either way. Shared by Rocket Hop and Chase Hop.
 */
export const walk = (state: SimulationState, critter: Critter, direction: Direction): RuleOutcome => {
  const head = critter.bodyCells[0] ?? 0;
  const target = stepCell(head, direction, 1);
  const blocked = state.board[target]?.occupantCritterId !== null;

  if (blocked) {
    return {
      turnEnds: true,
      effect: {
        type: 'SLIDE',
        critterId: critter.id,
        moved: false,
        cells: [...critter.bodyCells],
        direction,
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
      direction,
      vacated,
    },
  };
};

/** Rocket Hop: walk one tile in the slot's direction. */
export const executeSlide: RuleFn = (state, critter, slot) => walk(state, critter, slot.direction);