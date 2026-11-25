import { describe, expect, it } from 'vitest';
import { assemble } from '../assemble';
import { createGame, step } from '../game';
import { ISA } from '../isa';
import { assemblePreset } from '../presets';
import { createRng } from '../rng';
import type { Rng } from '../rng';
import type { GameConfig } from '../types';
import { sizeCap } from '../types';
import { allowedOperandKinds, check, hasErrors } from './check';
import { compile } from './compile';
import { CONDITIONS, CORE_CELLS, createIdMaker, KNOBS } from './types';
import type { Block, Brain, IdMaker, RawOperand } from './types';

/**
 * Random valid brains (design 10, requirement 6.2): whatever the workshop accepts must assemble, and a brain made
 * only of the standard blocks must never ask the umpire for a kill or a claim without probing first.
 */

const between = (rng: Rng, min: number, max: number): number => min + rng.int(max - min + 1);
const pick = <T,>(rng: Rng, items: readonly T[]): T => items[rng.int(items.length)];

const randomOperand = (rng: Rng, role: Parameters<typeof allowedOperandKinds>[0]): RawOperand | null => {
  const kinds = allowedOperandKinds(role);
  if (kinds.length === 0) return null;
  const kind = pick(rng, kinds);
  if (kind === 'named' || kind === 'pointedBy') return { kind, name: pick(rng, CORE_CELLS) };
  return { kind, n: between(rng, -60, 60) };
};

const randomRaw = (rng: Rng, make: IdMaker): Block => {
  const info = pick(rng, ISA);
  const count = between(rng, info.minOperands, info.maxOperands);
  const a = count >= 1 ? randomOperand(rng, info.a) : null;
  const b = count >= 2 ? randomOperand(rng, info.b) : null;
  return { id: make(), kind: 'raw', op: info.name, a, b: a === null ? null : b };
};

const randomBlocks = (rng: Rng, make: IdMaker, depth: number, raw: boolean): Block[] => {
  const blocks: Block[] = [];
  const count = between(rng, 0, 4);
  for (let i = 0; i < count; i += 1) {
    const roll = rng.int(raw ? 9 : 8);
    if (roll === 0) blocks.push({ id: make(), kind: 'look', step: between(rng, KNOBS.lookStep.min, KNOBS.lookStep.max) });
    else if (roll === 1 && depth < 2) blocks.push({ id: make(), kind: 'if', when: pick(rng, CONDITIONS), then: randomBlocks(rng, make, depth + 1, raw) });
    else if (roll === 2) blocks.push({ id: make(), kind: 'attack' });
    else if (roll === 3) blocks.push({ id: make(), kind: 'copy' });
    else if (roll === 4) blocks.push({ id: make(), kind: 'poke', distance: between(rng, KNOBS.pokeDistance.min, KNOBS.pokeDistance.max), adapt: rng.int(2) === 0 });
    else if (roll === 5) blocks.push({ id: make(), kind: 'wait', count: between(rng, KNOBS.waitCount.min, KNOBS.waitCount.max) });
    else if (roll === 6) blocks.push({ id: make(), kind: 'restart' });
    else if (roll === 8) blocks.push(randomRaw(rng, make));
    else blocks.push({ id: make(), kind: 'look', step: 7 });
  }
  return blocks;
};

const randomBrain = (rng: Rng, raw: boolean): Brain => ({
  name: `Random ${rng.int(1000)}`,
  hide: between(rng, 0, 20),
  steps: randomBlocks(rng, createIdMaker(), 0, raw),
});

const ARENA = 2000; // a roomy cap, so size rarely refuses a random brain
const options = { protectedLimit: 20, sizeCap: sizeCap(ARENA) };

describe('compile: random brains', { timeout: 120_000 }, () => {
  it('every brain without an error compiles to text the assembler accepts (3,000 brains, raw blocks included)', () => {
    const rng = createRng(20261125);
    let compiledCount = 0;
    for (let i = 0; i < 3000; i += 1) {
      const brain = randomBrain(rng, true);
      if (hasErrors(check(brain, options))) continue;
      const result = compile(brain, options);
      if (!result.ok) continue; // too big
      compiledCount += 1;
      const assembled = assemble(result.text, { arenaSize: ARENA, protectedLimit: options.protectedLimit, sizeCap: options.sizeCap });
      if (!assembled.ok) throw new Error(`${JSON.stringify(assembled.errors[0])}\n${JSON.stringify(brain)}\n${result.text}`);
      expect(assembled.species.size).toBe(result.size);
      expect(result.map.words).toHaveLength(result.size);
    }
    expect(compiledCount).toBeGreaterThan(1500);
  });

  it('standard-block brains never kill or claim without probing first (300 brains against the Replicator)', () => {
    const rng = createRng(1961);
    const replicator = assemblePreset('replicator', 20, 1000);
    if (!replicator.ok) throw new Error('replicator');
    const forbidden = new Set(['kill-without-probe', 'claim-without-probe']);
    let played = 0;
    for (let i = 0; i < 300; i += 1) {
      const random = randomBrain(rng, false);
      // Most random orders put a reaction before any look, which the checker refuses; start with a look so many play.
      const brain: Brain = { ...random, steps: [{ id: 'first', kind: 'look', step: between(rng, 1, 20) }, ...random.steps] };
      if (hasErrors(check(brain, { protectedLimit: 20 }))) continue;
      const result = compile(brain, { protectedLimit: 20, sizeCap: 100 });
      if (!result.ok) continue;
      const assembled = assemble(result.text, { arenaSize: 1000, protectedLimit: 20, sizeCap: 100 });
      if (!assembled.ok) throw new Error(JSON.stringify(assembled.errors));
      const config: GameConfig = { species: [assembled.species, replicator.species], arenaSize: 1000, protectedLimit: 20, timeLimit: 60_000, loopLimit: 2000, seed: 1 + (i % 17) };
      const game = createGame(config);
      step(game, config.timeLimit);
      played += 1;
      const why = game.species[0].stats.exterminated;
      if (why !== null && forbidden.has(why.kind)) throw new Error(`${why.kind}\n${result.text}`);
    }
    expect(played).toBeGreaterThan(100);
  });
});
