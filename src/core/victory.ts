import { isAlive } from './state';
import type { SimulationState, SpeciesId } from './types';

const livingCritters = (state: SimulationState, species: SpeciesId) =>
  Object.values(state.critters).filter((c) => c.species === species && isAlive(c));

/** Tiles occupied by a species' living Critters. */
export const countTiles = (state: SimulationState, species: SpeciesId): number =>
  livingCritters(state, species).reduce((sum, c) => sum + c.bodyCells.length, 0);

/** Total Knockout: the surviving species wins when the other has no living Critters. */
export const knockoutWinner = (state: SimulationState): SpeciesId | null => {
  const playerAlive = livingCritters(state, 'PLAYER').length > 0;
  const enemyAlive = livingCritters(state, 'ENEMY').length > 0;
  if (playerAlive && !enemyAlive) return 'PLAYER';
  if (enemyAlive && !playerAlive) return 'ENEMY';
  return null;
};

/** Territory dominance once the round limit is reached; null while time remains. */
export const timeLimitWinner = (state: SimulationState): SpeciesId | 'DRAW' | null => {
  if (state.roundNumber < state.maxRounds) return null;
  const player = countTiles(state, 'PLAYER');
  const enemy = countTiles(state, 'ENEMY');
  if (player === enemy) return 'DRAW';
  return player > enemy ? 'PLAYER' : 'ENEMY';
};
