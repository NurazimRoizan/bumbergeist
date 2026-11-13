import { DIRECTIONS, nearestCell, stepCell, torusDistance } from '../address';
import { isAlive } from '../state';
import type { Critter, Direction, SimulationState } from '../types';
import { walk } from './slide';
import type { RuleFn } from './types';

/**
 * The enemy tile Chase Hop heads for: the nearest tile of the spotted (locked) enemy,
 * or, with no lock, the nearest tile of any living enemy. Null when there is none.
 */
export const chaseGoal = (state: SimulationState, critter: Critter): number | null => {
  const head = critter.bodyCells[0] ?? 0;
  const lockId = state.species[critter.species].lockedTargetCritterId;
  const locked = lockId === null ? undefined : state.critters[lockId];
  const pool =
    locked && isAlive(locked) && locked.species !== critter.species
      ? [locked]
      : Object.values(state.critters).filter((c) => c.species !== critter.species && isAlive(c));
  return nearestCell(
    head,
    pool.flatMap((c) => c.bodyCells),
  );
};

/**
 * The direction that gets the head closest to the goal. Free tiles are preferred over
 * occupied ones; ties go in the order UP, RIGHT, DOWN, LEFT. Only directions that
 * shorten the walk count, so the hop never wanders away. With nowhere better to go the
 * answer is the best blocked direction (the hop then bumps), or UP when there is no goal.
 */
export const chooseChaseDirection = (state: SimulationState, critter: Critter): Direction => {
  const goal = chaseGoal(state, critter);
  const head = critter.bodyCells[0] ?? 0;
  if (goal === null) return 'UP';
  const current = torusDistance(head, goal);

  let bestFree: { direction: Direction; distance: number } | null = null;
  let bestAny: { direction: Direction; distance: number } | null = null;
  for (const direction of DIRECTIONS) {
    const next = stepCell(head, direction, 1);
    const distance = torusDistance(next, goal);
    if (distance >= current) continue;
    if (bestAny === null || distance < bestAny.distance) bestAny = { direction, distance };
    const free = state.board[next]?.occupantCritterId === null;
    if (free && (bestFree === null || distance < bestFree.distance)) bestFree = { direction, distance };
  }
  return (bestFree ?? bestAny)?.direction ?? 'UP';
};

/** Chase Hop: one snake step toward the spotted enemy. */
export const executeChase: RuleFn = (state, critter) => walk(state, critter, chooseChaseDirection(state, critter));
