import { describe, expect, it } from 'vitest';
import { assemble, createGame, ISA, presetById, step } from '../../core/darwin';
import { MANUAL, manualCode, TERMS, TUTORIAL_FINAL } from './manual';

describe('the Manual', () => {
  it('has every code sample assemble without errors', () => {
    const samples = manualCode();
    expect(samples.length).toBeGreaterThan(20);
    for (const sample of samples) {
      const result = assemble(sample, { sizeCap: 100, protectedLimit: 20, arenaSize: 1000 });
      expect(result.ok, `${sample}\n${result.ok ? '' : JSON.stringify(result.errors)}`).toBe(true);
    }
  });

  it('has an example for every instruction', () => {
    const instructions = MANUAL.find((section) => section.id === 'instructions');
    const text = instructions?.blocks.map((block) => (block.kind === 'p' ? block.text : '')).join('\n') ?? '';
    for (const entry of ISA) expect(text, entry.name).toContain(`${entry.name}`);
    expect(instructions?.blocks.filter((block) => block.kind === 'code')).toHaveLength(ISA.length);
  });

  it('ends the tutorial with the Replicator preset itself', () => {
    expect(TUTORIAL_FINAL).toBe(presetById('replicator').source(20));
    const tutorial = MANUAL.find((section) => section.id === 'tutorial');
    const last = tutorial?.blocks.filter((block) => block.kind === 'code').at(-1);
    expect(last?.kind === 'code' && last.text).toBe(TUTORIAL_FINAL);
  });

  it('lists every deviation D-A to D-J, and explains every term', () => {
    const differences = JSON.stringify(MANUAL.find((section) => section.id === 'differences'));
    for (const letter of 'ABCDEFGHIJ') expect(differences).toContain(`(D-${letter})`);
    for (const definition of Object.values(TERMS)) expect(definition.length).toBeGreaterThan(20);
    expect(new Set(MANUAL.map((section) => section.id)).size).toBe(MANUAL.length);
  });
});

describe('the tutorial steps behave as the Manual says', () => {
  it('step 1 is removed for leaving the arena, and steps 2 to 5 break no rule (against a harmless 30-word opponent)', () => {
    const tutorial = MANUAL.find((section) => section.id === 'tutorial');
    const steps = (tutorial?.blocks ?? []).filter((block) => block.kind === 'code').map((block) => (block.kind === 'code' ? block.text : ''));
    expect(steps).toHaveLength(5);
    const target = assemble(Array.from({ length: 30 }, () => 'NOP').join('\n'));
    if (!target.ok) throw new Error('target');
    const outcomes = steps.map((text) => {
      const result = assemble(text, { sizeCap: 100, protectedLimit: 20, arenaSize: 1000 });
      if (!result.ok) throw new Error(text);
      const game = createGame(
        { species: [result.species, target.species], arenaSize: 1000, protectedLimit: 20, timeLimit: 200_000, loopLimit: 2000, seed: 5 },
        [
          { species: 1, origin: 0 },
          { species: 2, origin: 900 },
        ],
      );
      step(game, 200_000);
      return game.species[0].stats.exterminated?.kind ?? null;
    });
    expect(outcomes).toEqual(['address-out-of-arena', null, null, null, null]);
  });
});
