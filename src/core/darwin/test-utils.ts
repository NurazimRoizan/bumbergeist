import { assemble } from './assemble';
import { createGame, step } from './game';
import type { Placement } from './setup';
import type { Game } from './state';
import type { GameConfig, GameEvent, Species } from './types';

/** Test helpers for the Darwin engine. Not part of the public API. */

export const assembleOrThrow = (text: string, protectedLimit = 20, arenaSize = 1000): Species => {
  const result = assemble(text, { sizeCap: 2000, protectedLimit, arenaSize });
  if (!result.ok) throw new Error(`test program does not assemble: ${JSON.stringify(result.errors)}\n${text}`);
  return result.species;
};

export interface Scenario {
  /** Program text per species, species 1 first. */
  readonly programs: readonly string[];
  /** Where each individual starts. */
  readonly placements: readonly Placement[];
  readonly arenaSize?: number;
  readonly protectedLimit?: number;
  readonly timeLimit?: number;
  readonly loopLimit?: number;
  readonly seed?: number;
}

/** A game with hand-placed individuals. The species with the smallest program starts with control. */
export const makeGame = (scenario: Scenario): Game => {
  const protectedLimit = scenario.protectedLimit ?? 20;
  const config: GameConfig = {
    species: scenario.programs.map((text) => assembleOrThrow(text, protectedLimit, scenario.arenaSize ?? 400)),
    arenaSize: scenario.arenaSize ?? 400,
    protectedLimit,
    timeLimit: scenario.timeLimit ?? 100_000,
    loopLimit: scenario.loopLimit ?? 2000,
    seed: scenario.seed ?? 1,
  };
  return createGame(config, scenario.placements);
};

/** A program of `n` NOPs, to make a species bigger so that the other species starts first. */
export const filler = (n: number): string => Array.from({ length: n }, () => 'NOP').join('\n');

export const run = (game: Game, count: number): number => step(game, count).executed;

export const eventsOf = <K extends GameEvent['kind']>(game: Game, kind: K): Extract<GameEvent, { kind: K }>[] =>
  game.events.filter((event): event is Extract<GameEvent, { kind: K }> => event.kind === kind);

/**
 * Checks the arena against the individuals and the counters. Returns the problems found (empty when sound):
 * every live individual owns exactly its own block, no cell has two owners, free cells have no owner, and the
 * cell and individual counters match what is in the arena.
 */
export const checkInvariants = (game: Game): string[] => {
  const problems: string[] = [];
  const { owner, ownerSpecies, size } = game.arena;
  const expectedOwner = new Int32Array(size);
  const cells = game.species.map(() => 0);
  const alive = game.species.map(() => 0);
  for (const individual of game.individuals.values()) {
    const length = game.species[individual.species - 1].def.size;
    if (individual.origin < 0 || individual.origin + length > size) problems.push(`individual ${individual.id} leaves the arena`);
    alive[individual.species - 1] += 1;
    for (let cell = individual.origin; cell < individual.origin + length && cell < size; cell += 1) {
      if (expectedOwner[cell] !== 0) problems.push(`cell ${cell} has two owners`);
      expectedOwner[cell] = individual.id + 1;
      cells[individual.species - 1] += 1;
    }
  }
  for (let cell = 0; cell < size; cell += 1) {
    if (owner[cell] !== expectedOwner[cell]) problems.push(`owner of cell ${cell} is ${owner[cell]}, expected ${expectedOwner[cell]}`);
    if (owner[cell] === 0 && ownerSpecies[cell] !== 0) problems.push(`free cell ${cell} has a species`);
    if (problems.length > 10) return problems;
  }
  const sortedOrigins = [...game.individuals.values()].map((individual) => individual.origin).sort((a, b) => a - b);
  if (JSON.stringify(sortedOrigins) !== JSON.stringify(game.blocks)) problems.push('the sorted block list does not match the individuals');
  game.species.forEach((runtime, index) => {
    if (runtime.stats.cells !== cells[index]) problems.push(`species ${index + 1} counts ${runtime.stats.cells} cells, arena has ${cells[index]}`);
    if (runtime.stats.alive !== alive[index]) problems.push(`species ${index + 1} counts ${runtime.stats.alive} alive, found ${alive[index]}`);
  });
  if (game.individualSpecies.length !== game.nextId) problems.push('individualSpecies does not cover every id');
  for (const individual of game.individuals.values()) {
    if (game.individualSpecies[individual.id] !== individual.species) problems.push(`individualSpecies is wrong for ${individual.id}`);
  }
  if (game.result === null) {
    if (game.current === null) problems.push('no result but nobody has control');
    else if (!game.individuals.has(game.current.id)) problems.push('control belongs to a dead individual');
  } else if (game.current !== null) problems.push('the game is over but somebody has control');
  return problems;
};
