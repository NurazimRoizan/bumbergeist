import { RULES } from './rules';
import type { RuleTable } from './rules/types';
import { cloneState } from './state';
import { endTurn, wakeCritter } from './turn';
import type { SimulationState, StepResult } from './types';
import { knockoutWinner, timeLimitWinner } from './victory';

/**
 * Executes exactly one Sticker for the Critter at the front of the turn queue.
 * Pure: never mutates `state`; all work happens on a structural copy.
 * `rules` is injectable so the orchestration can be tested independently.
 */
export const stepWithRules = (state: SimulationState, rules: RuleTable): StepResult => {
  const next = cloneState(state);

  if (next.winner !== null) return { nextState: next, eventEffect: { type: 'NONE' } };

  const activeId = next.turnQueue[0];
  const critter = activeId === undefined ? undefined : next.critters[activeId];
  if (!critter) return { nextState: next, eventEffect: { type: 'NONE' } };

  // A fresh turn wakes the Critter; mid-combo steps keep it awake.
  if (next.comboStepsThisTurn === 0) wakeCritter(critter);

  const belt = next.species[critter.species].belt;
  const sticker = belt[critter.pc];
  if (!sticker) throw new Error(`step: ${critter.id} has pc ${critter.pc} outside its belt`);

  // Advance the program counter before the rule runs; rules never read pc.
  critter.pc = (critter.pc + 1) % belt.length;

  const queueBefore = new Set(next.turnQueue);
  const { turnEnds, effect } = rules[sticker.type](next, critter, sticker);

  next.winner = knockoutWinner(next);
  if (next.winner === null && turnEnds) {
    const newborns = next.turnQueue.filter((id) => !queueBefore.has(id));
    endTurn(next, critter, newborns);
    next.winner = timeLimitWinner(next);
  }

  next.activeCritterId = next.turnQueue[0] ?? null;
  return { nextState: next, eventEffect: effect };
};

/** Public entry point: one Sticker, one pure state transition. */
export const stepSimulation = (state: SimulationState): StepResult => stepWithRules(state, RULES);
