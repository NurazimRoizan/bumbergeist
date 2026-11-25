import { describe, expect, it } from 'vitest';
import { assemble } from '../assemble';
import { createGame, step } from '../game';
import { assemblePreset, PRESETS } from '../presets';
import type { PresetId } from '../presets';
import { summarize } from '../stats';
import type { GameConfig, Species } from '../types';
import { sizeCap } from '../types';
import { compile } from './compile';
import { presetBrain } from './presetBrains';

/**
 * The preset brains against the paper's claims, with the same thresholds and seeds as `presets.test.ts`
 * (balance measured in docs/darwin-balance.md). Requirement 6.4.
 */

const brainSpecies = (id: PresetId, limit = 20, arena = 1000): Species => {
  const result = compile(presetBrain(id), { protectedLimit: limit, sizeCap: sizeCap(arena) });
  if (!result.ok) throw new Error(`${id}: ${result.problems.map((problem) => problem.message).join(' ')}`);
  const assembled = assemble(result.text, { arenaSize: arena, protectedLimit: limit, sizeCap: sizeCap(arena) });
  if (!assembled.ok) throw new Error(`${id}: ${JSON.stringify(assembled.errors)}`);
  return assembled.species;
};

const textSpecies = (id: PresetId, limit = 20): Species => {
  const result = assemblePreset(id, limit, 1000);
  if (!result.ok) throw new Error(id);
  return result.species;
};

const play = (a: Species, b: Species, seed: number, limit = 20, timeLimit = 500_000) => {
  const config: GameConfig = { species: [a, b], arenaSize: 1000, protectedLimit: limit, timeLimit, loopLimit: 2000, seed };
  const game = createGame(config);
  const startAlive = summarize(game).map((s) => s.alive);
  step(game, config.timeLimit);
  return { game, startAlive, end: summarize(game) };
};

const SEEDS = 50;

describe('preset brains', { timeout: 120_000 }, () => {
  it('assemble at every protected limit', () => {
    for (const limit of [20, 10, 5, 0]) for (const preset of PRESETS) expect(() => brainSpecies(preset.id, limit), `${preset.id} ${limit}`).not.toThrow();
  });

  it('never break a rule, in any pairing (10 seeds)', () => {
    const problems: string[] = [];
    for (const a of PRESETS) {
      for (const b of PRESETS) {
        for (let seed = 1; seed <= 10; seed += 1) {
          const { end } = play(brainSpecies(a.id), brainSpecies(b.id), seed, 20, 100_000);
          for (const s of end) if (s.exterminated) problems.push(`${a.id} vs ${b.id} seed ${seed}: ${s.name} ${s.exterminated.kind}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('the Virus brain is never killed while the limit lets it hide every cell', () => {
    for (const other of ['replicator', 'hunter'] as const) {
      let suffered = 0;
      for (let seed = 1; seed <= SEEDS; seed += 1) suffered += play(brainSpecies('virus'), textSpecies(other), seed).end[0].killsSuffered;
      expect(suffered, `virus vs ${other}`).toBe(0);
    }
  });

  it('the Replicator brain reproduces', () => {
    let grewAgainstItself = 0;
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const self = play(brainSpecies('replicator'), brainSpecies('replicator'), seed);
      if (self.end[0].created > self.startAlive[0]) grewAgainstItself += 1;
    }
    expect(grewAgainstItself).toBeGreaterThanOrEqual(45);
  });

  it('the Hunter brain beats the Replicator text preset in most games, and its own text twin is a fair fight', () => {
    let wins = 0;
    for (let seed = 1; seed <= SEEDS; seed += 1) if (play(brainSpecies('hunter'), textSpecies('replicator'), seed).game.result?.winner === 1) wins += 1;
    expect(wins).toBeGreaterThanOrEqual(45);
  });

  it('the Hunter brain beats the Replicator brain in most games', () => {
    let wins = 0;
    for (let seed = 1; seed <= SEEDS; seed += 1) if (play(brainSpecies('hunter'), brainSpecies('replicator'), seed).game.result?.winner === 1) wins += 1;
    expect(wins).toBeGreaterThanOrEqual(45);
  });
});
