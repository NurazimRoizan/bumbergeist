import { describe, expect, it } from 'vitest';
import { assemble } from '../assemble';
import { createGame, step } from '../game';
import { assemblePreset } from '../presets';
import { placeIndividuals } from '../setup';
import type { GameConfig } from '../types';
import { blameBlock, blockOfViolation, originOf } from './blame';
import { applyFix, check, hasErrors } from './check';
import type { Problem } from './check';
import { compile } from './compile';
import { createIdMaker, MAX_BLOCKS, newBlock } from './types';
import type { Block, Brain } from './types';

const context = { protectedLimit: 20 };
const brainOf = (steps: readonly Block[], hide = 6): Brain => ({ name: 'Test', hide, steps });
const messages = (problems: readonly Problem[]): string[] => problems.map((problem) => problem.message);

describe('check: advice', () => {
  it('has nothing to say about a well-formed replicator', () => {
    const make = createIdMaker();
    const brain = brainOf([
      { id: make(), kind: 'look', step: 5 },
      { id: make(), kind: 'if', when: 'empty', then: [{ id: make(), kind: 'copy' }] },
      { id: make(), kind: 'if', when: 'enemy', then: [{ id: make(), kind: 'attack' }] },
    ]);
    expect(check(brain, context)).toEqual([]);
  });

  it('warns about an Attack that is not inside If enemy, and offers to wrap it', () => {
    const make = createIdMaker();
    const brain = brainOf([{ id: make(), kind: 'look', step: 7 }, { id: make(), kind: 'attack' }]);
    const problems = check(brain, context);
    expect(problems).toHaveLength(1);
    expect(problems[0].severity).toBe('warning');
    expect(problems[0].message).toMatch(/own creatures/);
    const fix = problems[0].fix;
    expect(fix).toBeDefined();
    if (fix === undefined) return;
    const fixed = applyFix(brain, fix, make);
    expect(check(fixed, context)).toEqual([]);
    expect(fixed.steps[1]).toMatchObject({ kind: 'if', when: 'enemy' });
  });

  it('warns about Copy and Poke outside If empty', () => {
    const make = createIdMaker();
    const problems = check(brainOf([{ id: make(), kind: 'look', step: 7 }, { id: make(), kind: 'copy' }, { id: make(), kind: 'poke', distance: 3, adapt: true }]), context);
    expect(messages(problems).filter((text) => /If it is empty/.test(text))).toHaveLength(2);
  });

  it('refuses a block that reacts before anything has looked, and adds a Look at the top', () => {
    const make = createIdMaker();
    const brain = brainOf([{ id: make(), kind: 'if', when: 'enemy', then: [{ id: make(), kind: 'attack' }] }]);
    const problems = check(brain, context);
    const lookFirst = problems.find((problem) => /nothing has looked/.test(problem.message));
    expect(lookFirst?.severity).toBe('error');
    expect(lookFirst?.fix).toEqual({ kind: 'addLook' });
    if (lookFirst?.fix === undefined) return;
    const fixed = applyFix(brain, lookFirst.fix, make);
    expect(fixed.steps[0].kind).toBe('look');
    expect(check(fixed, context)).toEqual([]);
  });

  it('warns that a creature that never asks the umpire is removed after 2,000 steps', () => {
    const make = createIdMaker();
    const problems = check(brainOf([{ id: make(), kind: 'wait', count: 2 }]), context);
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toMatch(/2,000 steps/);
    expect(problems[0].blockId).toBeNull();
  });

  it('accepts a raw PROBE as an umpire call', () => {
    const make = createIdMaker();
    const brain = brainOf([{ id: make(), kind: 'raw', op: 'PROBE', a: { kind: 'number', n: 0 }, b: { kind: 'named', name: 'me' } }]);
    // `#0` is not a cell, so this raw block is an error; with a cell it is fine and counts as an umpire call.
    expect(hasErrors(check(brain, context))).toBe(true);
    const good = brainOf([{ id: make(), kind: 'raw', op: 'PROBE', a: { kind: 'cell', n: 0 }, b: { kind: 'named', name: 'me' } }]);
    expect(check(good, context)).toEqual([]);
  });

  it('warns when hide is more than the game allows, and says how many count', () => {
    const make = createIdMaker();
    const problems = check(brainOf([{ id: make(), kind: 'look', step: 7 }], 15), { protectedLimit: 5 });
    expect(problems[0].message).toMatch(/only the first 5 of your 15/);
  });
});

describe('check: errors', () => {
  const make = createIdMaker();
  it('rejects knobs out of range, a third level of Ifs, and too many blocks', () => {
    expect(hasErrors(check(brainOf([{ id: make(), kind: 'look', step: 0 }]), context))).toBe(true);
    expect(hasErrors(check(brainOf([{ id: make(), kind: 'look', step: 21 }]), context))).toBe(true);
    expect(hasErrors(check(brainOf([{ id: make(), kind: 'look', step: 1.5 }]), context))).toBe(true);
    expect(hasErrors(check(brainOf([{ id: make(), kind: 'wait', count: 11 }]), context))).toBe(true);
    expect(hasErrors(check(brainOf([{ id: make(), kind: 'poke', distance: 24, adapt: false }]), context))).toBe(true);
    expect(hasErrors(check(brainOf([{ id: make(), kind: 'look', step: 7 }], 21), context))).toBe(true);

    const deep: Block = {
      id: make(), kind: 'if', when: 'enemy',
      then: [{ id: make(), kind: 'if', when: 'friend', then: [{ id: make(), kind: 'if', when: 'empty', then: [] }] }],
    };
    expect(messages(check(brainOf([deep]), context)).some((text) => /2 levels deep/.test(text))).toBe(true);

    const many = Array.from({ length: MAX_BLOCKS + 1 }, () => newBlock('wait', make));
    expect(hasErrors(check(brainOf(many), context))).toBe(true);
  });

  it('rejects a raw block with the wrong operands, in plain words', () => {
    const bad = (block: Block) => messages(check(brainOf([block]), context)).join(' ');
    expect(bad({ id: make(), kind: 'raw', op: 'MOV', a: null, b: null })).toMatch(/MOV needs 2 operands, but 0 are filled in/);
    expect(bad({ id: make(), kind: 'raw', op: 'MOV', a: { kind: 'number', n: 1 }, b: { kind: 'number', n: 1 } })).toMatch(/second operand cannot be that kind/);
    expect(bad({ id: make(), kind: 'raw', op: 'JMP', a: { kind: 'addressOf', n: 1 }, b: null })).toMatch(/first operand cannot be that kind/);
    expect(bad({ id: make(), kind: 'raw', op: 'NOP', a: null, b: { kind: 'number', n: 1 } })).toMatch(/first is empty/);
    expect(bad({ id: make(), kind: 'raw', op: 'KILL', a: { kind: 'here', n: 100001 }, b: null })).toMatch(/whole number/);
  });

  it('rejects two blocks with the same id', () => {
    const a: Block = { id: 'x', kind: 'wait', count: 1 };
    expect(hasErrors(check(brainOf([a, a]), context))).toBe(true);
  });

  it('does not compile a brain with an error, and compiles one with only warnings', () => {
    const make2 = createIdMaker();
    expect(compile(brainOf([{ id: make2(), kind: 'wait', count: 99 }]), { protectedLimit: 20, sizeCap: 100 }).ok).toBe(false);
    expect(compile(brainOf([{ id: make2(), kind: 'look', step: 7 }, { id: make2(), kind: 'attack' }]), { protectedLimit: 20, sizeCap: 100 }).ok).toBe(true);
    expect(compile(brainOf([{ id: make2(), kind: 'attack' }]), { protectedLimit: 20, sizeCap: 100 }).ok).toBe(false);
  });
});

describe('blockOfViolation', () => {
  it('finds the block that broke a rule in a real game, after the engine removed the whole species', () => {
    const make = createIdMaker();
    // Writing into cell 999 of the arena is not this creature's own cell: the umpire removes it at the first try.
    // The creature is kept smaller than the rival, so it runs first (the smallest species starts).
    const bad: Block = { id: make(), kind: 'raw', op: 'MOV', a: { kind: 'number', n: 1 }, b: { kind: 'cell', n: 999 } };
    const brain = brainOf([bad], 0);
    const result = compile(brain, { protectedLimit: 20, sizeCap: 100 });
    if (!result.ok) throw new Error('compile');
    const species = assemble(result.text, { arenaSize: 1000, protectedLimit: 20, sizeCap: 100 });
    const rival = assemblePreset('virus', 20, 1000);
    if (!species.ok || !rival.ok) throw new Error('assemble');
    const config: GameConfig = { species: [species.species, rival.species], arenaSize: 1000, protectedLimit: 20, timeLimit: 100_000, loopLimit: 2000, seed: 3 };
    const game = createGame(config);
    step(game, config.timeLimit);
    const blamed = blameBlock(game, 1, result.map);
    expect(blamed?.violation.kind).toBe('write-outside-own-cells');
    expect(blamed?.blockId).toBe(bad.id);
    expect(game.individuals.size).toBeGreaterThan(0); // only the rival is left
    expect(blameBlock(game, 2, result.map)).toBeNull();
    const placements = placeIndividuals(config);
    expect(originOf(game, 0)).toBe(placements[0].origin);
    expect(originOf(game, 99_999)).toBeNull();
  });

  it('reads the block from the offset of pc in the individual\'s block', () => {
    const make = createIdMaker();
    const look: Block = { id: make(), kind: 'look', step: 7 };
    const result = compile(brainOf([look]), { protectedLimit: 20, sizeCap: 100 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const offset = result.map.words.indexOf(look.id);
    expect(blockOfViolation(result.map, { pc: 500 + offset }, 500)).toBe(look.id);
    expect(blockOfViolation(result.map, { pc: 500 }, 500)).toBeNull(); // the start PROBE is plumbing
    expect(blockOfViolation(result.map, { pc: 499 }, 500)).toBeNull();
    expect(blockOfViolation(result.map, { pc: 500 + result.size }, 500)).toBeNull();
  });
});
