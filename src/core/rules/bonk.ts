import { vacate } from '../state';
import type { RuleFn } from './types';

export const executeBonk: RuleFn = (state, critter) => {
  const mine = state.species[critter.species];
  const lockId = mine.lockedTargetCritterId;
  const target = lockId === null ? undefined : state.critters[lockId];

  if (!target || target.status === 'DEAD' || target.species === critter.species) {
    mine.lockedTargetCritterId = null; // clears any stale lock
    return { turnEnds: true, effect: { type: 'BONK_FIZZLE', critterId: critter.id } };
  }

  const cells = [...target.bodyCells];
  vacate(state.board, cells);
  target.status = 'DEAD';
  state.turnQueue = state.turnQueue.filter((id) => id !== target.id);
  mine.lockedTargetCritterId = null;

  return {
    turnEnds: true,
    effect: { type: 'HAMMER_SMASH', critterId: critter.id, targetCritterId: target.id, cells },
  };
};
