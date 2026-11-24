import { createRng } from './rng';
import { sizeCap, type GameConfig } from './types';

/**
 * Start-up (requirement 3.4, design 4): how many individuals each species gets, where they go, and who
 * runs first. Everything here is deterministic given the config and its seed.
 */

/** The cells each species may fill at the start: the lesser of 2000 and A / (2M). */
export const startShare = (arenaSize: number, speciesCount: number): number =>
  Math.min(2000, Math.floor(arenaSize / (2 * speciesCount)));

/** The largest number of individuals of size `size` that fit in the start share. */
export const startCount = (arenaSize: number, speciesCount: number, size: number): number =>
  Math.floor(startShare(arenaSize, speciesCount) / size);

export interface Placement {
  /** Species number, 1 to M. */
  readonly species: number;
  readonly origin: number;
}

/** Why a config cannot be played, in plain words. An empty list means it can. */
export const validateConfig = (config: GameConfig): string[] => {
  const problems: string[] = [];
  const count = config.species.length;
  if (count < 2) problems.push('A game needs at least two species.');
  if (count > 4) problems.push('A game can have at most four species.');
  if (!Number.isInteger(config.arenaSize) || config.arenaSize < 40) problems.push('The arena needs at least 40 cells.');
  if (!Number.isInteger(config.timeLimit) || config.timeLimit < 1) problems.push('The time limit must be at least 1 instruction.');
  if (!Number.isInteger(config.loopLimit) || config.loopLimit < 1) problems.push('The loop limit must be at least 1 instruction.');
  if (!Number.isInteger(config.protectedLimit) || config.protectedLimit < 0) problems.push('The protected-cell limit must be 0 or more.');
  if (!Number.isInteger(config.seed)) problems.push('The seed must be a whole number.');
  if (problems.length > 0) return problems;

  const cap = sizeCap(config.arenaSize);
  config.species.forEach((species, index) => {
    const label = `Species ${index + 1} (${species.name})`;
    if (species.size < 1 || species.words.length !== species.size) problems.push(`${label} is not a valid program.`);
    else if (species.size > cap) problems.push(`${label} has ${species.size} cells, but this arena allows at most ${cap}.`);
    else if (startCount(config.arenaSize, count, species.size) < 1) {
      problems.push(`${label} has ${species.size} cells, which is more than its starting share of ${startShare(config.arenaSize, count)} cells.`);
    }
    if (species.entry < 0 || species.entry >= species.size) problems.push(`${label} has its entry point outside the program.`);
    if (species.protectedOffsets.length > config.protectedLimit) {
      problems.push(`${label} protects ${species.protectedOffsets.length} cells, but the limit is ${config.protectedLimit}.`);
    }
    if (species.protectedOffsets.some((offset) => offset < 0 || offset >= species.size)) problems.push(`${label} protects a cell outside the program.`);
  });
  return problems;
};

/**
 * Places the starting individuals: species 1 first, then species 2, and so on, each at a seeded random origin that
 * overlaps nothing (50 tries), otherwise the first free run found from a random place. Call only on a valid config.
 */
export const placeIndividuals = (config: GameConfig): Placement[] => {
  const rng = createRng(config.seed);
  const used = new Uint8Array(config.arenaSize);
  const placements: Placement[] = [];
  const fits = (origin: number, size: number): boolean => {
    for (let cell = origin; cell < origin + size; cell += 1) if (used[cell] === 1) return false;
    return true;
  };
  config.species.forEach((species, index) => {
    const count = startCount(config.arenaSize, config.species.length, species.size);
    const positions = config.arenaSize - species.size + 1;
    for (let n = 0; n < count; n += 1) {
      let origin = -1;
      for (let attempt = 0; attempt < 50 && origin < 0; attempt += 1) {
        const candidate = rng.int(positions);
        if (fits(candidate, species.size)) origin = candidate;
      }
      if (origin < 0) {
        const start = rng.int(positions);
        for (let i = 0; i < positions && origin < 0; i += 1) {
          const candidate = (start + i) % positions;
          if (fits(candidate, species.size)) origin = candidate;
        }
      }
      if (origin < 0) continue;
      used.fill(1, origin, origin + species.size);
      placements.push({ species: index + 1, origin });
    }
  });
  return placements;
};

/** The placement that starts with control: the smallest species, the lowest address on a tie. */
export const firstToRun = (config: GameConfig, placements: readonly Placement[]): Placement | null => {
  let best: Placement | null = null;
  let bestSize = Infinity;
  for (const placement of placements) {
    const size = config.species[placement.species - 1].size;
    if (size < bestSize || (size === bestSize && best !== null && placement.origin < best.origin)) {
      best = placement;
      bestSize = size;
    }
  }
  return best;
};
