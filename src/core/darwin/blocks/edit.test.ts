import { describe, expect, it } from 'vitest';
import { brainOutline, findPlace, insertBlock, moveBlock, moveBlockTo, removeBlock, replaceBlock } from './edit';
import type { Block, Brain } from './types';

const look: Block = { id: 'look', kind: 'look', step: 7 };
const attack: Block = { id: 'attack', kind: 'attack' };
const copy: Block = { id: 'copy', kind: 'copy' };
const wait: Block = { id: 'wait', kind: 'wait', count: 1 };
const enemy: Block = { id: 'enemy', kind: 'if', when: 'enemy', then: [attack, copy] };
const brain: Brain = { name: 'T', hide: 0, steps: [look, enemy, wait] };

const ids = (b: Brain): unknown => b.steps.map((block) => (block.kind === 'if' ? { [block.id]: block.then.map((child) => child.id) } : block.id));

describe('brain edits', () => {
  it('finds, inserts and removes at any level', () => {
    expect(findPlace(brain, 'copy')).toEqual({ parent: 'enemy', index: 1 });
    expect(ids(insertBlock(brain, 'enemy', 0, { id: 'w2', kind: 'restart' }))).toEqual(['look', { enemy: ['w2', 'attack', 'copy'] }, 'wait']);
    expect(ids(insertBlock(brain, null, 99, { id: 'w2', kind: 'restart' }))).toEqual(['look', { enemy: ['attack', 'copy'] }, 'wait', 'w2']);
    expect(ids(removeBlock(brain, 'attack'))).toEqual(['look', { enemy: ['copy'] }, 'wait']);
    expect(removeBlock(brain, 'nope')).toEqual(brain);
  });

  it('moves up and down inside a list, and steps out of an If at its ends', () => {
    expect(ids(moveBlock(brain, 'copy', -1))).toEqual(['look', { enemy: ['copy', 'attack'] }, 'wait']);
    expect(ids(moveBlock(brain, 'attack', -1))).toEqual(['look', 'attack', { enemy: ['copy'] }, 'wait']);
    expect(ids(moveBlock(brain, 'copy', 1))).toEqual(['look', { enemy: ['attack'] }, 'copy', 'wait']);
    expect(ids(moveBlock(brain, 'look', -1))).toEqual(ids(brain));
    expect(ids(moveBlock(brain, 'wait', -1))).toEqual(['look', 'wait', { enemy: ['attack', 'copy'] }]);
  });

  it('moves to a place, and refuses to put an If inside itself', () => {
    expect(ids(moveBlockTo(brain, 'wait', 'enemy', 1))).toEqual(['look', { enemy: ['attack', 'wait', 'copy'] }]);
    expect(ids(moveBlockTo(brain, 'look', null, 3))).toEqual([{ enemy: ['attack', 'copy'] }, 'wait', 'look']);
    expect(moveBlockTo(brain, 'enemy', 'enemy', 0)).toEqual(brain);
  });

  it('replaces a block\'s knobs, keeping an If\'s children', () => {
    expect(replaceBlock(brain, { id: 'look', kind: 'look', step: 3 }).steps[0]).toEqual({ id: 'look', kind: 'look', step: 3 });
    const changed = replaceBlock(brain, { id: 'enemy', kind: 'if', when: 'empty', then: [] });
    expect(changed.steps[1]).toEqual({ ...enemy, when: 'empty' });
    expect(replaceBlock(brain, { id: 'look', kind: 'wait', count: 1 })).toEqual(brain);
  });

  it('writes an outline with nested step numbers', () => {
    expect(brainOutline(brain, (block) => block.kind)).toEqual(['Step 1: look', 'Step 2: if', 'Step 2.1: attack', 'Step 2.2: copy', 'Step 3: wait']);
  });
});
