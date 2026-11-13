import { advanceCursor, DIRECTIONS, stepCell } from '../address';
import { DEFAULT_PEEK_PATIENCE, opponentOf } from '../state';
import type { Critter, Direction, SimulationState } from '../types';
import type { RuleFn, RuleOutcome } from './types';

export const MAX_COMBO_STEPS = 6;
export const HOP_OFFSET = 2;
export const FAR_OFFSET = 5;
/**
 * A missed Peek repeats (the belt rewinds to it) only while the Critter is still searching:
 * nothing spotted yet and fewer than species.maxPeekMisses misses in a row (8 unless the
 * Custom Sandbox changed it). After that the belt moves on, so a belt can walk (Chase Hop)
 * or hatch instead of searching forever.
 */
export const MAX_PEEK_MISSES = DEFAULT_PEEK_PATIENCE;

/**
 * PEEK_SPIN: the first enemy among the four tiles touching the head, checked in the
 * order UP, RIGHT, DOWN, LEFT on the torus (edges wrap within their row or column);
 * the tile above the head when there is none.
 */
export const chooseSpinCell = (state: SimulationState, critter: Critter): number => {
  const head = critter.bodyCells[0] ?? 0;
  for (const direction of DIRECTIONS) {
    const neighbor = stepCell(head, direction, 1);
    const species = state.board[neighbor]?.occupantSpecies ?? null;
    if (species !== null && species !== critter.species) return neighbor;
  }
  return stepCell(head, 'UP', 1);
};

/** Shared probe evaluation once the cursor has been chosen. */
const probe = (
  state: SimulationState,
  critter: Critter,
  cursor: number,
  direction: Direction | null,
): RuleOutcome => {
  critter.probeCursor = cursor;
  const cell = state.board[cursor];
  if (!cell) throw new Error(`peek: invalid cursor ${cursor}`);
  cell.lastProbedBy = critter.species;

  const isEnemy = cell.occupantSpecies !== null && cell.occupantSpecies !== critter.species;
  const target = isEnemy && cell.occupantCritterId ? state.critters[cell.occupantCritterId] : undefined;
  const hit = target !== undefined && target.status !== 'SHIELDED' && target.status !== 'DEAD';

  if (!hit) {
    // A missed Peek keeps its belt slot while the Critter is still searching: step.ts already
    // advanced pc, so rewind it. It gives up (moves on) once an enemy is spotted or after
    // MAX_PEEK_MISSES misses in a row.
    critter.missStreak += 1;
    const lockId = state.species[critter.species].lockedTargetCritterId;
    const lockedTarget = lockId === null ? undefined : state.critters[lockId];
    const holdsLock = lockedTarget !== undefined && lockedTarget.status !== 'DEAD';
    if (!holdsLock && critter.missStreak < state.species[critter.species].maxPeekMisses) {
      const beltLength = state.species[critter.species].belt.length;
      critter.pc = (critter.pc + beltLength - 1) % beltLength;
    } else {
      critter.missStreak = 0;
    }
    return {
      turnEnds: true,
      effect: {
        type: 'PEEK_PING',
        critterId: critter.id,
        species: critter.species,
        cell: cursor,
        hit: false,
        targetCritterId: null,
        direction,
        stoleLock: false,
        comboStep: state.comboStepsThisTurn,
      },
    };
  }

  critter.missStreak = 0;
  const mine = state.species[critter.species];
  const theirs = state.species[opponentOf(critter.species)];
  mine.lockedTargetCritterId = target.id;
  const stoleLock = theirs.lockedTargetCritterId !== null;
  theirs.lockedTargetCritterId = null;
  state.comboStepsThisTurn += 1;

  return {
    turnEnds: state.comboStepsThisTurn >= MAX_COMBO_STEPS,
    effect: {
      type: 'PEEK_PING',
      critterId: critter.id,
      species: critter.species,
      cell: cursor,
      hit: true,
      targetCritterId: target.id,
      direction,
      stoleLock,
      comboStep: state.comboStepsThisTurn,
    },
  };
};

export const executePeekHop: RuleFn = (state, critter, slot) =>
  probe(state, critter, advanceCursor(critter.probeCursor, slot.direction, HOP_OFFSET), slot.direction);

export const executePeekFar: RuleFn = (state, critter, slot) =>
  probe(state, critter, advanceCursor(critter.probeCursor, slot.direction, FAR_OFFSET), slot.direction);

export const executePeekSpin: RuleFn = (state, critter) =>
  probe(state, critter, chooseSpinCell(state, critter), null);
