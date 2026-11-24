import { createGame, step } from './game';
import type { Game } from './state';
import { cellsBySpecies } from './stats';
import type { EndReason, GameConfig } from './types';

/**
 * Many games of the same programs and settings on consecutive seeds (requirement 13, task 10.1), without drawing.
 * No timers here: the caller asks for a slice of work at a time (`run(instructions)`) and decides when to yield, so
 * the page stays responsive and Cancel is simply "stop asking". Each game is exactly what a single game with that
 * seed would be, because the engine is deterministic.
 */

export interface BatchGameResult {
  readonly seed: number;
  /** Species number, or 'draw'. */
  readonly winner: number | 'draw';
  readonly reason: EndReason;
  /** Instructions the game took. */
  readonly t: number;
  /** Cells held by each species at the end. */
  readonly cells: readonly number[];
}

export interface BatchSummary {
  readonly games: number;
  /** Wins of each species, in species order. */
  readonly wins: readonly number[];
  readonly draws: number;
  /** Average cells held at the end, per species. */
  readonly averageCells: readonly number[];
}

export interface Batch {
  readonly seeds: readonly number[];
  readonly results: readonly BatchGameResult[];
  /** Finished games, out of `seeds.length`. */
  readonly finished: number;
  readonly done: boolean;
  /** Runs at most `instructions` instructions, across as many games as that takes. Returns how many ran. */
  run(instructions: number): number;
}

export const createBatch = (config: Omit<GameConfig, 'seed'>, seeds: readonly number[]): Batch => {
  const results: BatchGameResult[] = [];
  let index = 0;
  let current: Game | null = null;
  const batch: Batch = {
    seeds,
    results,
    get finished() {
      return results.length;
    },
    get done() {
      return results.length >= seeds.length;
    },
    run(instructions) {
      let spent = 0;
      while (spent < instructions && index < seeds.length) {
        if (current === null) current = createGame({ ...config, seed: seeds[index] });
        spent += step(current, instructions - spent).executed;
        const result = current.result;
        if (result === null && current.current !== null) continue;
        // A game with nobody in control and no result cannot run (setup validation prevents it): count it as a draw
        // rather than stall the batch.
        results.push(
          result === null
            ? { seed: seeds[index], winner: 'draw', reason: 'no-individuals', t: current.t, cells: cellsBySpecies(current) }
            : { seed: seeds[index], winner: result.winner, reason: result.reason, t: result.t, cells: cellsBySpecies(current) },
        );
        current = null;
        index += 1;
      }
      return spent;
    },
  };
  return batch;
};

export const summarizeBatch = (results: readonly BatchGameResult[], speciesCount: number): BatchSummary => {
  const wins = Array.from({ length: speciesCount }, () => 0);
  const totals = Array.from({ length: speciesCount }, () => 0);
  let draws = 0;
  for (const result of results) {
    if (result.winner === 'draw') draws += 1;
    else wins[result.winner - 1] += 1;
    result.cells.forEach((cells, s) => {
      totals[s] += cells;
    });
  }
  return {
    games: results.length,
    wins,
    draws,
    averageCells: totals.map((total) => (results.length === 0 ? 0 : Math.round(total / results.length))),
  };
};

/** `count` consecutive seeds from `first`, wrapping after `maxSeed` back to 1. */
export const consecutiveSeeds = (first: number, count: number, maxSeed: number): number[] =>
  Array.from({ length: count }, (_, i) => ((first - 1 + i) % maxSeed) + 1);
