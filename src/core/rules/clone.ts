import { scanStep, stepCell } from '../address';
import { isAlive, occupy } from '../state';
import type { BoardCell, Critter, Direction } from '../types';
import type { RuleFn } from './types';

/** Population cap: a species cannot have more living Critters than this. */
export const MAX_CRITTERS_PER_SPECIES = 6;

/** Number of candidate start addresses examined, beginning right after the tail. */
export const CLONE_SEARCH_WINDOW = 16;

/**
 * The cells of a straight window of `length` tiles starting at `start` and
 * extending in `direction`. It wraps inside its row or column at a board edge.
 */
export const windowCells = (start: number, direction: Direction, length: number): number[] =>
  Array.from({ length }, (_, i) => stepCell(start, direction, i));

const windowIsEmpty = (board: readonly BoardCell[], cells: readonly number[]): boolean =>
  new Set(cells).size === cells.length &&
  cells.every((index) => board[index]?.occupantCritterId === null);

/**
 * The first free window for a baby, or null. Candidate start cells are the 16
 * tiles that follow `tail` in the scan order of `direction`; the window
 * itself is a straight line in `direction`. Returns the window's cells, head first.
 */
export const findCloneWindow = (
  board: readonly BoardCell[],
  tail: number,
  length: number,
  direction: Direction,
): number[] | null => {
  for (let k = 0; k < CLONE_SEARCH_WINDOW; k++) {
    const cells = windowCells(scanStep(tail, direction, 1 + k), direction, length);
    if (windowIsEmpty(board, cells)) return cells;
  }
  return null;
};
export const executeClone: RuleFn = (state, critter, slot) => {
  const living = Object.values(state.critters).filter(
    (c) => c.species === critter.species && isAlive(c),
  ).length;
  if (living >= MAX_CRITTERS_PER_SPECIES) {
    return { turnEnds: true, effect: { type: 'CLONE_CRAMPED', critterId: critter.id } };
  }

  const length = state.species[critter.species].belt.length;
  const tail = critter.bodyCells[length - 1] ?? critter.bodyCells[critter.bodyCells.length - 1] ?? 0;
  const cells = findCloneWindow(state.board, tail, length, slot.direction);

  if (cells === null) {
    return { turnEnds: true, effect: { type: 'CLONE_CRAMPED', critterId: critter.id } };
  }

  const prefix = critter.species === 'PLAYER' ? 'P' : 'E';
  const baby: Critter = {
    id: `${prefix}-${state.nextCritterSeq}`,
    species: critter.species,
    bodyCells: cells,
    pc: 0,
    probeCursor: cells[0] ?? tail,
    status: 'SLEEPING',
    missStreak: 0,
  };
  state.nextCritterSeq += 1;
  state.critters[baby.id] = baby;
  state.turnQueue.push(baby.id);
  occupy(state.board, baby);

  return {
    turnEnds: true,
    effect: {
      type: 'EGG_HATCH',
      critterId: critter.id,
      babyCritterId: baby.id,
      cells: [...baby.bodyCells],
      direction: slot.direction,
    },
  };
};
