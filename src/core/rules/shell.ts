import { opponentOf } from '../state';
import type { RuleFn } from './types';

export const executeShell: RuleFn = (state, critter) => {
  // Species-wide, per the spec: wipes any enemy Target Lock, whichever Critter it was on.
  state.species[opponentOf(critter.species)].lockedTargetCritterId = null;
  critter.status = 'SHIELDED';
  return { turnEnds: true, effect: { type: 'SHELL_UP', critterId: critter.id } };
};
