import { nearestCell, torusDistance } from '../address';
import { vacate } from '../state';
import type { RuleFn } from './types';

/**
 * How far a Bonk reaches: walking distance on the torus (rows plus columns, each
 * the short way round) from the hammer's head to the nearest tile of the target.
 * Peeks can spot an enemy anywhere; getting close enough to hit it is up to the belt.
 */
export const BONK_RANGE = 3;

export const executeBonk: RuleFn = (state, critter) => {
  const mine = state.species[critter.species];
  const lockId = mine.lockedTargetCritterId;
  const target = lockId === null ? undefined : state.critters[lockId];

  if (!target || target.status === 'DEAD' || target.species === critter.species) {
    mine.lockedTargetCritterId = null; // clears any stale lock
    return {
      turnEnds: true,
      effect: { type: 'BONK_FIZZLE', critterId: critter.id, reason: 'NO_LOCK', targetCell: null },
    };
  }

  const head = critter.bodyCells[0] ?? 0;
  const nearest = nearestCell(head, target.bodyCells);
  if (nearest === null || torusDistance(head, nearest) > BONK_RANGE) {
    // Too far: a whiff. The lock stays, so the belt can walk closer and try again.
    return {
      turnEnds: true,
      effect: { type: 'BONK_FIZZLE', critterId: critter.id, reason: 'OUT_OF_RANGE', targetCell: nearest },
    };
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