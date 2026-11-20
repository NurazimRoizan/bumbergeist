import { BONK_RANGE, nearestCell, stepSimulation, torusDistance, toRowCol } from '../../core';
import type { BeltEntry, SpeciesId } from '../../core';
import { buildLessonState } from '../../store/lessonMatch';
import type { LessonMatch } from '../../store/lessonMatch';

/**
 * Bonks that only land because the board loops (decision: the "over the edge" level). The board is a torus: a hammer
 * at the right edge reaches a tile at the left edge. For each Bonk that smashes a Critter, this compares the distance
 * on a flat board (no looping) with the real one. A wrap bonk is one where the flat distance is more than the Bonk
 * reach (`BONK_RANGE`, 3) and the real distance is within it. Pure; plays the match with the engine.
 */

export interface WrapBonk {
  /** Who swung the hammer. */
  readonly by: SpeciesId;
  /** `turnNumber` after the step. */
  readonly turn: number;
  readonly hammerHead: number;
  /** The tile of the victim nearest the hammer. */
  readonly target: number;
  readonly flatDistance: number;
  readonly loopDistance: number;
}

const MAX_STEPS = 6000;

/** Rows plus columns between two cells on a flat board (no looping). */
export function flatDistance(a: number, b: number): number {
  const from = toRowCol(a);
  const to = toRowCol(b);
  return Math.abs(from.row - to.row) + Math.abs(from.col - to.col);
}

/** True when the two cells are within Bonk reach only by looping round an edge of the board. */
export const isWrapReach = (head: number, target: number): boolean =>
  flatDistance(head, target) > BONK_RANGE && torusDistance(head, target) <= BONK_RANGE;

/** Every wrap bonk in a whole match, in order. Empty when the belt is refused. */
export function wrapBonks(match: LessonMatch, playerBelt: readonly BeltEntry[]): WrapBonk[] {
  const built = buildLessonState(match, playerBelt);
  if (!built.ok) return [];
  let state = built.value;
  const found: WrapBonk[] = [];
  for (let i = 0; i < MAX_STEPS && state.winner === null; i++) {
    const stepped = stepSimulation(state);
    const effect = stepped.eventEffect;
    state = stepped.nextState;
    if (effect.type !== 'HAMMER_SMASH') continue;
    const swinger = state.critters[effect.critterId];
    if (!swinger) continue;
    const head = swinger.bodyCells[0];
    if (head === undefined) continue;
    const target = nearestCell(head, effect.cells);
    if (target === null) continue;
    if (!isWrapReach(head, target)) continue;
    found.push({
      by: swinger.species,
      turn: state.turnNumber,
      hammerHead: head,
      target,
      flatDistance: flatDistance(head, target),
      loopDistance: torusDistance(head, target),
    });
  }
  return found;
}
