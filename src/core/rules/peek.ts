import { DIRECTIONS, stepCell } from '../address';
import { DEFAULT_PEEK_PATIENCE, opponentOf } from '../state';
import type { Critter, Direction, SimulationState, Sticker } from '../types';
import type { RuleFn, RuleOutcome } from './types';

export const MAX_COMBO_STEPS = 6;
export const HOP_OFFSET = 2;
export const FAR_OFFSET = 5;
/**
 * A missed Peek repeats (the belt rewinds to it) only while the Critter is still searching:
 * nothing spotted yet and fewer than the slot's own tries (per-sticker-patience) in a row, or
 * species.maxPeekMisses when the slot has none (8 unless a level or the Custom Sandbox says otherwise). After that the belt moves on, so a belt can walk (Chase Hop)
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

/**
 * The tile a Frog or Far Peek looks at: distance tiles from the HEAD in the sticker's direction, in a straight line
 * (it wraps inside its row or column at a board edge). It depends only on where the head is and on `distance`.
 */
export const peekCell = (critter: Critter, direction: Direction, distance: number): number =>
  stepCell(critter.bodyCells[0] ?? 0, direction, distance);

/**
 * How far the next try of a Frog or Far Peek looks: one step further for every miss in a row on this slot (Frog Peek
 * 2, 4, 6, ...; Far Peek 5, 10, 15, ...), always from the head. A search therefore sweeps along its line instead of
 * looking at the same tile again. The miss count goes back to 0 whenever the belt moves on (a hit, a held lock or the
 * patience running out), so the next Peek slot, and the next trip round the belt, start from the first step again.
 */
export const peekDistance = (critter: Critter, step: number): number => step * (critter.missStreak + 1);

/** Shared probe evaluation once the cursor has been chosen. */
const probe = (
  state: SimulationState,
  critter: Critter,
  cursor: number,
  direction: Direction | null,
  slot: Sticker,
  distance: number | null = null,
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
    // the slot's own tries (or the species' maxPeekMisses when it has none) misses in a row.
    critter.missStreak += 1;
    const lockId = state.species[critter.species].lockedTargetCritterId;
    const lockedTarget = lockId === null ? undefined : state.critters[lockId];
    const holdsLock = lockedTarget !== undefined && lockedTarget.status !== 'DEAD';
    if (!holdsLock && critter.missStreak < (slot.patience ?? state.species[critter.species].maxPeekMisses)) {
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
        ...(distance === null ? {} : { distance }),
        // Only an enemy tile whose Critter is shielded: the Peek bounced off the shell.
        ...(target?.status === 'SHIELDED' ? { blockedByShield: true } : {}),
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
      ...(distance === null ? {} : { distance }),
    },
  };
};

export const executePeekHop: RuleFn = (state, critter, slot) => {
  const distance = peekDistance(critter, HOP_OFFSET);
  return probe(state, critter, peekCell(critter, slot.direction, distance), slot.direction, slot, distance);
};

export const executePeekFar: RuleFn = (state, critter, slot) => {
  const distance = peekDistance(critter, FAR_OFFSET);
  return probe(state, critter, peekCell(critter, slot.direction, distance), slot.direction, slot, distance);
};

export const executePeekSpin: RuleFn = (state, critter, slot) =>
  probe(state, critter, chooseSpinCell(state, critter), null, slot);
