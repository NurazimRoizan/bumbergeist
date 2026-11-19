import { countTiles, entriesOf } from '../core';
import type { SpeciesId, StartFacing } from '../core';
import { hasHammer, nextSlotIndex, toBeltKey } from './beltModel';
import type { ActiveOpponentId, GameStore, PlaybackState, Speed } from './useGameStore';

/**
 * Selectors return primitives so Zustand's default `Object.is` equality only
 * re-renders a component when the value it shows actually changes.
 */

export type LockHolder = SpeciesId | 'NONE';

export const selectRound = (s: GameStore): number => s.sim.roundNumber;
export const selectMaxRounds = (s: GameStore): number => s.sim.maxRounds;
export const selectWinner = (s: GameStore): SpeciesId | 'DRAW' | null => s.sim.winner;
export const selectPlayback = (s: GameStore): PlaybackState => s.playback;
export const selectSpeed = (s: GameStore): Speed => s.speed;
export const selectOpponentId = (s: GameStore): ActiveOpponentId => s.opponentId;

/** A species' belt as a comma-joined string (a primitive); decode with `parseBeltKey`. */
export const selectBeltKeyOf =
  (species: SpeciesId) =>
  (s: GameStore): string =>
    toBeltKey(entriesOf(s.sim.species[species].belt));
export const selectBeltLengthOf =
  (species: SpeciesId) =>
  (s: GameStore): number =>
    s.sim.species[species].belt.length;
export const selectHasHammerOf =
  (species: SpeciesId) =>
  (s: GameStore): boolean =>
    hasHammer(s.sim.species[species].belt);
/** Belt slot the species' next Critter will run; -1 when none is alive. */
export const selectNextSlotOf =
  (species: SpeciesId) =>
  (s: GameStore): number =>
    nextSlotIndex(s.sim, species) ?? -1;
export const selectMatchId = (s: GameStore): number => s.matchId;
/** The start facing chosen for a species. */
export const selectFacingOf =
  (species: SpeciesId) =>
  (s: GameStore): StartFacing =>
    s.facing[species];

/** Peek patience of a species (misses in a row before its belt moves on). */
export const selectPatienceOf =
  (species: SpeciesId) =>
  (s: GameStore): number =>
    s.sim.species[species].maxPeekMisses;

/**
 * Consecutive Peek misses of the species' next Critter while it is searching (its belt has
 * rewound to the Peek), or 0 when it is not searching.
 */
export const selectSearchMissesOf =
  (species: SpeciesId) =>
  (s: GameStore): number => {
    for (const id of s.sim.turnQueue) {
      const critter = s.sim.critters[id];
      if (critter && critter.species === species) return critter.missStreak;
    }
    return 0;
  };

/** Player-belt shortcuts. */
export const selectBeltKey = selectBeltKeyOf('PLAYER');
export const selectBeltLength = selectBeltLengthOf('PLAYER');
export const selectHasHammer = selectHasHammerOf('PLAYER');
export const selectNextSlot = selectNextSlotOf('PLAYER');
/** Living tiles for a species, e.g. `useGameStore(selectTiles('PLAYER'))`. */
export const selectTiles =
  (species: SpeciesId) =>
  (s: GameStore): number =>
    countTiles(s.sim, species);

/**
 * Which species currently holds a Target Lock. The engine clears the other
 * lock on every successful Peek, so at most one can be set; if both ever were,
 * the Player's is reported first.
 */
export const selectLockHolder = (s: GameStore): LockHolder => {
  const { PLAYER, ENEMY } = s.sim.species;
  if (PLAYER.lockedTargetCritterId !== null) return 'PLAYER';
  if (ENEMY.lockedTargetCritterId !== null) return 'ENEMY';
  return 'NONE';
};

/** How a finished match ended; null while undecided. */
export const selectFinishReason = (s: GameStore): 'KNOCKOUT' | 'TIME_LIMIT' | null => {
  if (s.sim.winner === null) return null;
  return s.sim.roundNumber >= s.sim.maxRounds ? 'TIME_LIMIT' : 'KNOCKOUT';
};
