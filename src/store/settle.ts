import { countTiles, stepSimulation } from '../core';
import type { SimulationState, VisualEffect } from '../core';

/**
 * The look-ahead behind decision D112: is the rest of this match already decided? Only clones add tiles and only Mega
 * Bonk removes them, so once neither can change a tile count any more the match just plays on to the round limit. This
 * plays the rest of the match on the engine (pure: `stepSimulation` never touches its input) and returns its end when
 * no tile count changes on the way, or null when something still changes. The end is exactly what playing on gives.
 */
export interface SettledEnd {
  /** The finished state. */
  readonly state: SimulationState;
  /** The effect of the last step (the one that ended the match). */
  readonly effect: VisualEffect;
  /** How many steps were skipped. */
  readonly steps: number;
}

/** A guard against a state that never finishes; far more than any real match needs. */
export const MAX_LOOKAHEAD_STEPS = 50_000;

export function settledEnd(sim: SimulationState): SettledEnd | null {
  if (sim.winner !== null) return null;
  const player = countTiles(sim, 'PLAYER');
  const enemy = countTiles(sim, 'ENEMY');
  let state = sim;
  for (let steps = 1; steps <= MAX_LOOKAHEAD_STEPS; steps++) {
    const { nextState, eventEffect } = stepSimulation(state);
    if (countTiles(nextState, 'PLAYER') !== player || countTiles(nextState, 'ENEMY') !== enemy) return null;
    if (nextState.winner !== null) return { state: nextState, effect: eventEffect, steps };
    state = nextState;
  }
  return null;
}
