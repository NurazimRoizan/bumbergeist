import { describe, expect, it } from 'vitest';
import { consecutiveSeeds, createBatch, summarizeBatch } from './batch';
import { createGame, step } from './game';
import { assemblePreset } from './presets';
import { cellsBySpecies } from './stats';
import type { GameConfig } from './types';

const species = (['hunter', 'replicator'] as const).map((id) => {
  const result = assemblePreset(id);
  if (!result.ok) throw new Error(id);
  return result.species;
});
const base: Omit<GameConfig, 'seed'> = { species, arenaSize: 1000, protectedLimit: 20, timeLimit: 200_000, loopLimit: 2000 };

describe('createBatch', () => {
  it('gives each seed exactly the result of a single game with that seed, however the work is sliced', () => {
    const seeds = consecutiveSeeds(41, 6, 999_999);
    const batch = createBatch(base, seeds);
    let calls = 0;
    while (!batch.done) {
      batch.run(777);
      calls += 1;
    }
    expect(calls).toBeGreaterThan(6);
    expect(batch.results.map((result) => result.seed)).toEqual(seeds);
    for (const result of batch.results) {
      const game = createGame({ ...base, seed: result.seed });
      step(game, base.timeLimit);
      expect(result, `seed ${result.seed}`).toEqual({
        seed: result.seed,
        winner: game.result?.winner,
        reason: game.result?.reason,
        t: game.result?.t,
        cells: cellsBySpecies(game),
      });
    }
  });

  it('reports progress, runs no more than asked, and does nothing once done', () => {
    const batch = createBatch(base, [1, 2, 3]);
    expect(batch.finished).toBe(0);
    expect(batch.run(100)).toBeLessThanOrEqual(100);
    expect(batch.done).toBe(false);
    while (!batch.done) batch.run(50_000);
    expect(batch.finished).toBe(3);
    expect(batch.run(1000)).toBe(0);
  });

  it('can be cancelled by simply not asking for more: the finished games stay as they were', () => {
    const batch = createBatch(base, consecutiveSeeds(7, 20, 999_999));
    while (batch.finished < 2) batch.run(5000);
    const kept = batch.results.map((result) => ({ ...result }));
    expect(batch.done).toBe(false);
    expect(batch.results).toEqual(kept);
  });

  it('ends games on the time limit too', () => {
    const virus = assemblePreset('virus');
    if (!virus.ok) throw new Error('virus');
    const batch = createBatch({ ...base, species: [virus.species, virus.species], timeLimit: 20_000 }, [1, 2]);
    while (!batch.done) batch.run(100_000);
    expect(batch.results.every((result) => result.reason === 'time-out' && result.t === 20_000)).toBe(true);
  });
});

describe('summarizeBatch and seeds', () => {
  it('counts wins and draws and averages the cells', () => {
    const summary = summarizeBatch(
      [
        { seed: 1, winner: 1, reason: 'last-species', t: 10, cells: [600, 0] },
        { seed: 2, winner: 2, reason: 'last-species', t: 10, cells: [0, 500] },
        { seed: 3, winner: 'draw', reason: 'time-out', t: 10, cells: [100, 100] },
        { seed: 4, winner: 1, reason: 'time-out', t: 10, cells: [301, 100] },
      ],
      2,
    );
    expect(summary).toEqual({ games: 4, wins: [2, 1], draws: 1, averageCells: [250, 175] });
    expect(summarizeBatch([], 2)).toEqual({ games: 0, wins: [0, 0], draws: 0, averageCells: [0, 0] });
  });

  it('gives consecutive seeds and wraps after the largest one', () => {
    expect(consecutiveSeeds(5, 3, 999_999)).toEqual([5, 6, 7]);
    expect(consecutiveSeeds(999_998, 4, 999_999)).toEqual([999_998, 999_999, 1, 2]);
  });
});
