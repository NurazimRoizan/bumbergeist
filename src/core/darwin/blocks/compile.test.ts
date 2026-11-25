import { describe, expect, it } from 'vitest';
import { assemble } from '../assemble';
import { ISA } from '../isa';
import { sizeCap } from '../types';
import { allowedOperandKinds } from './check';
import { compile } from './compile';
import type { CompileOptions } from './compile';
import { BLOCK_KINDS, createIdMaker, newBlock } from './types';
import type { Block, Brain, RawOperand, RawOperandKind } from './types';

const options: CompileOptions = { protectedLimit: 20, sizeCap: sizeCap(1000) };
const ids = () => createIdMaker();

const brainOf = (steps: readonly Block[], hide = 6): Brain => ({ name: 'Test', hide, steps });

const compiled = (brain: Brain, opts: CompileOptions = options) => {
  const result = compile(brain, opts);
  if (!result.ok) throw new Error(result.problems.map((p) => p.message).join(' | '));
  return result;
};

const assembled = (brain: Brain, opts: CompileOptions = options) => {
  const { text } = compiled(brain, opts);
  const result = assemble(text, { arenaSize: 1000, protectedLimit: opts.protectedLimit, sizeCap: opts.sizeCap });
  if (!result.ok) throw new Error(`${JSON.stringify(result.errors)}\n${text}`);
  return result.species;
};

describe('compile: every block assembles', () => {
  it('compiles each kind of block alone', () => {
    for (const kind of BLOCK_KINDS) {
      const make = ids();
      const block = newBlock(kind, make);
      expect(() => assembled(brainOf([newBlock('look', make), block])), kind).not.toThrow();
    }
  });

  it('compiles a replicator-like brain with the size the assembler counts', () => {
    const make = ids();
    const brain = brainOf([
      { id: make(), kind: 'look', step: 5 },
      { id: make(), kind: 'if', when: 'empty', then: [{ id: make(), kind: 'copy' }] },
      { id: make(), kind: 'if', when: 'enemy', then: [{ id: make(), kind: 'attack' }] },
    ]);
    const result = compiled(brain);
    const species = assembled(brain);
    expect(result.size).toBe(species.size);
    expect(species.name).toBe('Test');
    expect(species.protectedOffsets).toHaveLength(6);
    expect(species.entry).toBe(0);
  });

  it('compiles nested Ifs and a wait', () => {
    const make = ids();
    const brain = brainOf([
      { id: make(), kind: 'look', step: 3 },
      { id: make(), kind: 'if', when: 'enemy', then: [{ id: make(), kind: 'if', when: 'friend', then: [{ id: make(), kind: 'wait', count: 3 }] }] },
    ]);
    expect(() => assembled(brain)).not.toThrow();
  });

  it('lays out the data cells as me, res, res1, res2 in a row', () => {
    const make = ids();
    const species = assembled(brainOf([{ id: make(), kind: 'look', step: 7 }]));
    const text = species.source.split('\n');
    const at = text.findIndex((line) => line.startsWith('me:'));
    expect(text.slice(at, at + 4).map((line) => line.split(':')[0])).toEqual(['me', 'res', 'res1', 'res2']);
  });

  it('adds the adapt prologue only when a poke adapts', () => {
    const make = ids();
    const adapting = compiled(brainOf([{ id: make(), kind: 'look', step: 7 }, { id: make(), kind: 'poke', distance: 3, adapt: true }])).text;
    const plain = compiled(brainOf([{ id: make(), kind: 'look', step: 7 }, { id: make(), kind: 'poke', distance: 3, adapt: false }])).text;
    expect(adapting).toMatch(/ADD #2, inc/);
    expect(plain).not.toMatch(/ADD #2, inc/);
    expect(plain).toMatch(/inc\d+:\s+DAT #0, 3/);
  });

  it('keeps every label unique with several copies and pokes', () => {
    const make = ids();
    const brain = brainOf([
      { id: make(), kind: 'look', step: 7 },
      { id: make(), kind: 'if', when: 'empty', then: [{ id: make(), kind: 'copy' }, { id: make(), kind: 'copy' }] },
      { id: make(), kind: 'if', when: 'empty', then: [{ id: make(), kind: 'poke', distance: 5, adapt: true }] },
      { id: make(), kind: 'if', when: 'empty', then: [{ id: make(), kind: 'poke', distance: 9, adapt: true }] },
    ]);
    expect(() => assembled(brain, { protectedLimit: 20, sizeCap: 200 })).not.toThrow();
  });

  it('writes a raw block with the operand kinds in the assembler\'s syntax', () => {
    const make = ids();
    const raw: Block = { id: make(), kind: 'raw', op: 'MOV', a: { kind: 'number', n: 4 }, b: { kind: 'named', name: 'ptr' } };
    expect(compiled(brainOf([raw])).text).toMatch(/MOV #4, ptr/);    const indirect: Block = { id: make(), kind: 'raw', op: 'ADD', a: { kind: 'addressOf', n: 2 }, b: { kind: 'pointedBy', name: 'ptr' } };
    expect(compiled(brainOf([indirect])).text).toMatch(/ADD &2, @ptr/);
  });
});

describe('compile: header and limits', () => {
  it('cuts the hidden cells down to the limit, and writes a comment when the limit is 0', () => {
    const make = ids();
    const steps = [{ id: make(), kind: 'look', step: 7 } as const];
    expect(compiled(brainOf(steps, 15), { protectedLimit: 5, sizeCap: 100 }).text).toMatch(/^\.name Test\n\.protect 0-4\n/);
    expect(compiled(brainOf(steps, 15), { protectedLimit: 0, sizeCap: 100 }).text).toMatch(/\n; no protected cells/);
  });

  it('cleans the name', () => {
    const make = ids();
    const steps = [{ id: make(), kind: 'wait', count: 1 } as const];
    expect(compiled({ name: '  a;b\nc  ', hide: 0, steps }).text.startsWith('.name a b c\n')).toBe(true);
    expect(compiled({ name: '   ', hide: 0, steps }).text.startsWith('.name My creature\n')).toBe(true);
  });

  it('says plainly when the brain is too big, with its size', () => {
    const make = ids();
    const result = compile(brainOf([{ id: make(), kind: 'look', step: 7 }, { id: make(), kind: 'if', when: 'empty', then: [{ id: make(), kind: 'copy' }] }]), { protectedLimit: 20, sizeCap: 20 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.size).toBeGreaterThan(20);
      expect(result.problems[0].message).toMatch(/Too big for this arena: \d+ of 20 cells/);
    }
  });

  it('refuses a brain with an error, without a size', () => {
    const make = ids();
    const result = compile(brainOf([{ id: make(), kind: 'look', step: 99 }]), options);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.size).toBeNull();
  });
});

describe('compile: the map', () => {
  it('points words and lines at the right blocks', () => {
    const make = ids();
    const look: Block = { id: make(), kind: 'look', step: 7 };
    const attack: Block = { id: make(), kind: 'attack' };
    const iff: Block = { id: make(), kind: 'if', when: 'enemy', then: [attack] };
    const brain = brainOf([look, iff]);
    const { text, map, size } = compiled(brain);
    const lines = text.split('\n');

    expect(map.words).toHaveLength(size);
    expect(map.words.filter((id) => id === look.id)).toHaveLength(8);
    expect(map.words.filter((id) => id === attack.id)).toHaveLength(1);
    expect(map.words.filter((id) => id === iff.id)).toHaveLength(3);

    const range = (id: string) => {
      const found = map.lines.find((entry) => entry.blockId === id);
      if (found === undefined) throw new Error(`no range for ${id}`);
      return lines.slice(found.from - 1, found.to);
    };
    expect(range(look.id)[0]).toMatch(/Look around/);
    expect(range(look.id).some((line) => line.includes('PROBE @ptr, res'))).toBe(true);
    expect(range(attack.id).some((line) => line.includes('KILL @ptr'))).toBe(true);
    // The If covers its child.
    expect(range(iff.id).some((line) => line.includes('KILL @ptr'))).toBe(true);
    // A block's word offset is the index of its instruction among the words.
    const killOffset = map.words.indexOf(attack.id);
    const assemble1 = assembled(brain);
    expect(assemble1.words[killOffset].op).toBe(13); // KILL
  });
});

describe('compile: the raw block', () => {
  it('assembles every instruction with every operand kind it allows', () => {
    const sample = (kind: RawOperandKind): RawOperand => (kind === 'named' || kind === 'pointedBy' ? { kind, name: 'res' } : { kind, n: 2 });
    let count = 0;
    for (const info of ISA) {
      const aKinds = info.maxOperands >= 1 ? allowedOperandKinds(info.a) : [];
      const bKinds = info.maxOperands >= 2 ? allowedOperandKinds(info.b) : [];
      const pairs: [RawOperand | null, RawOperand | null][] = [];
      if (info.minOperands === 0) pairs.push([null, null]);
      for (const a of aKinds) {
        if (info.minOperands <= 1) pairs.push([sample(a), null]);
        for (const b of bKinds) pairs.push([sample(a), sample(b)]);
      }
      for (const [a, b] of pairs) {
        const make = ids();
        const block: Block = { id: make(), kind: 'raw', op: info.name, a, b };
        expect(() => assembled(brainOf([{ id: make(), kind: 'look', step: 7 }, block])), `${info.name} ${JSON.stringify([a, b])}`).not.toThrow();
        count += 1;
      }
    }
    expect(count).toBeGreaterThan(200);
  });
});
