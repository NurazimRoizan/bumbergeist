import { describe, expect, it } from 'vitest';
import { BLOCK_KINDS, brainOutline, presetBrain } from '../../core/darwin';
import { OP_CHOICES, sentence, SHELF } from './workshopModel';

describe('workshop words', () => {
  it('has a shelf tile for every kind of block, with short blurbs', () => {
    expect(SHELF.map((entry) => entry.kind)).toEqual([...BLOCK_KINDS]);
    for (const entry of SHELF) {
      expect(entry.blurb.split(' ').length).toBeLessThanOrEqual(5);
      expect(entry.help.length).toBeGreaterThan(20);
    }
  });

  it('writes each block as a sentence with its knobs', () => {
    expect(sentence({ id: 'a', kind: 'look', step: 7 })).toBe('Look around, jumping 7 cells each time.');
    expect(sentence({ id: 'a', kind: 'look', step: 1 })).toBe('Look around, jumping 1 cell each time.');
    expect(sentence({ id: 'a', kind: 'if', when: 'enemy', then: [] })).toBe('If it is an enemy: (nothing inside yet)');
    expect(sentence({ id: 'a', kind: 'poke', distance: 3, adapt: true })).toMatch(/^Poke 3 cells deeper, and change/);
    expect(sentence({ id: 'a', kind: 'wait', count: 2 })).toBe('Wait 2 steps.');
    expect(sentence({ id: 'a', kind: 'raw', op: 'MOV', a: { kind: 'number', n: 4 }, b: { kind: 'named', name: 'ptr' } })).toMatch(/^MOV 4, ptr: Copy a word/);
  });

  it('reads a preset brain as an outline', () => {
    expect(brainOutline(presetBrain('replicator'), sentence)).toEqual([
      'Step 1: Look around, jumping 5 cells each time.',
      'Step 2: If it is empty:',
      'Step 2.1: Copy yourself into the empty space.',
      'Step 3: If it is an enemy:',
      'Step 3.1: Attack what you saw.',
    ]);
  });

  it('lists all 15 instructions for the raw block', () => {
    expect(OP_CHOICES).toHaveLength(15);
  });
});
