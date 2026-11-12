import type { Critter, SimulationState } from './types';

/** Begins a Critter's turn: it wakes up and any shield from its last turn expires. */
export const wakeCritter = (critter: Critter): void => {
  critter.status = 'AWAKE';
};

/**
 * Ends the active Critter's turn on the working copy: rotates it to the back
 * of the queue (if alive), puts it to sleep (a fresh SHIELDED status is kept),
 * resets the combo counter and counts the turn.
 *
 * `newborns` are Critters hatched during this turn; they join the line AFTER
 * the parent, so a baby never cuts in front of the Critter that laid it.
 */
export const endTurn = (
  state: SimulationState,
  critter: Critter,
  newborns: readonly string[] = [],
): void => {
  state.turnQueue = state.turnQueue.filter((id) => id !== critter.id && !newborns.includes(id));
  if (critter.status !== 'DEAD') {
    state.turnQueue.push(critter.id);
    if (critter.status !== 'SHIELDED') critter.status = 'SLEEPING';
  }
  state.turnQueue.push(...newborns);
  state.comboStepsThisTurn = 0;
  state.turnNumber += 1;

  // Round bookkeeping: a round is one pass through the queue as it stood when
  // the round began. Mid-round kills/births only shift this by a few turns.
  state.turnsLeftInRound -= 1;
  if (state.turnsLeftInRound <= 0) {
    state.roundNumber += 1;
    state.turnsLeftInRound = state.turnQueue.length;
  }
};
