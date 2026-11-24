import { describe, expect, it } from 'vitest';
import { step } from './game';
import { wordAt } from './state';
import { eventsOf, filler, makeGame, run } from './test-utils';
import { MODE, OP } from './types';

/** Species 1 at 0 with `program`, species 2 (30 NOPs, never runs) at 300, in an arena of 400. */
const solo = (program: string, extra: { loopLimit?: number; timeLimit?: number; enemy?: string } = {}) =>
  makeGame({
    programs: [program, extra.enemy ?? filler(30)],
    placements: [
      { species: 1, origin: 0 },
      { species: 2, origin: 300 },
    ],
    loopLimit: extra.loopLimit,
    timeLimit: extra.timeLimit,
  });

describe('start of the game', () => {
  it('gives control to the smallest species at its entry point', () => {
    const game = solo('NOP\nNOP\nNOP');
    expect(game.current?.species).toBe(1);
    expect(game.pc).toBe(0);
    expect(game.t).toBe(0);
    expect(eventsOf(game, 'control')[0]).toMatchObject({ t: 0, from: null, reason: 'start' });
  });

  it('starts at the .entry offset', () => {
    const game = solo('.entry 2\nNOP\nNOP\nNOP');
    expect(game.pc).toBe(2);
  });

  it('counts instructions, and step reports how many ran', () => {
    const game = solo('NOP\nNOP\nNOP\nNOP');
    expect(run(game, 3)).toBe(3);
    expect(game.t).toBe(3);
    expect(game.pc).toBe(3);
  });
});

describe('instructions', () => {
  it('MOV #n writes DAT #0, #n into an own cell', () => {
    const game = solo('MOV #7, 2\nNOP\nNOP');
    run(game, 1);
    expect(wordAt(game, 2)).toEqual({ op: OP.DAT, aMode: MODE.IMMEDIATE, a: 0, bMode: MODE.IMMEDIATE, b: 7 });
  });

  it('MOV copies a whole word, through relative, indirect and absolute operands', () => {
    const relative = solo('MOV 2, 3\nNOP\nADD #5, 9\nNOP');
    run(relative, 1);
    expect(wordAt(relative, 3)).toEqual(wordAt(relative, 2));
    expect(wordAt(relative, 3).op).toBe(OP.ADD);

    // pointer cell 3 holds 2: relative to itself, so it points at cell 5
    const indirect = solo('MOV @3, 4\nNOP\nNOP\nDAT #0, 2\nDAT\nADD #1, 1');
    run(indirect, 1);
    expect(wordAt(indirect, 4)).toEqual(wordAt(indirect, 5));
    expect(wordAt(indirect, 4).op).toBe(OP.ADD);

    const absolute = solo('MOV =3, 2\nNOP\nNOP\nSUB #4, 1');
    run(absolute, 1);
    expect(wordAt(absolute, 2).op).toBe(OP.SUB);
  });

  it('MOV may read any cell, including an enemy cell', () => {
    const game = solo('MOV =300, 2\nNOP\nNOP', { enemy: `SUB #9, 1\n${filler(29)}` });
    run(game, 1);
    expect(game.result).toBeNull();
    expect(wordAt(game, 2).op).toBe(OP.SUB);
    expect(wordAt(game, 2).a).toBe(9);
  });

  it('ADD and SUB change the b field of the target, from a number or from a cell, and wrap at 32 bits', () => {
    const game = solo('ADD #5, 3\nSUB #3, 2\nNOP\nDAT #0, 10');
    run(game, 2);
    expect(wordAt(game, 3).b).toBe(12);
    const wrap = solo('ADD #1, 1\nDAT #0, 2147483647\nSUB #1, 1\nDAT #0, -2147483648');
    run(wrap, 1);
    expect(wordAt(wrap, 1).b).toBe(-2147483648);
    const under = solo('SUB #1, 2\nNOP\nDAT #0, -2147483648');
    run(under, 1);
    expect(wordAt(under, 2).b).toBe(2147483647);
    const fromCell = solo('ADD 2, 3\nNOP\nDAT #0, 4\nDAT #0, 100');
    run(fromCell, 1);
    expect(wordAt(fromCell, 3).b).toBe(104);
  });

  it('JMP sets the program counter', () => {
    const game = solo('JMP 2\nNOP\nNOP');
    run(game, 1);
    expect(game.pc).toBe(2);
  });

  it('JZ and JNZ jump on a number or a cell', () => {
    for (const [program, expected] of [
      ['JZ 2, #0\nNOP\nNOP', 2],
      ['JZ 2, #1\nNOP\nNOP', 1],
      ['JNZ 2, #1\nNOP\nNOP', 2],
      ['JNZ 2, #0\nNOP\nNOP', 1],
      ['JZ 2, 3\nNOP\nNOP\nDAT #0, 0', 2],
      ['JNZ 2, 3\nNOP\nNOP\nDAT #0, 5', 2],
      ['JNZ 2, 3\nNOP\nNOP\nDAT #0, 0', 1],
    ] as const) {
      const game = solo(program);
      run(game, 1);
      expect(game.pc, program).toBe(expected);
    }
  });

  it('DJN subtracts 1 from its cell and jumps while the result is not zero', () => {
    const game = solo('DJN 0, 1\nDAT #0, 3\nNOP');
    run(game, 1);
    expect(game.pc).toBe(0);
    expect(wordAt(game, 1).b).toBe(2);
    run(game, 1);
    expect(game.pc).toBe(0);
    run(game, 1);
    expect(wordAt(game, 1).b).toBe(0);
    expect(game.pc).toBe(1);
  });

  it('SEQ, SNE and SLT skip the next instruction', () => {
    for (const [program, expected] of [
      ['SEQ #1, #1\nNOP\nNOP', 2],
      ['SEQ #1, #2\nNOP\nNOP', 1],
      ['SNE #1, #2\nNOP\nNOP', 2],
      ['SNE #1, #1\nNOP\nNOP', 1],
      ['SLT #1, #2\nNOP\nNOP', 2],
      ['SLT #2, #1\nNOP\nNOP', 1],
      ['SLT #2, #2\nNOP\nNOP', 1],
      ['SLT #-5, #3\nNOP\nNOP', 2],
      ['SEQ 3, 4\nNOP\nNOP\nDAT #0, 7\nDAT #1, 7', 2],
      ['SLT 3, 4\nNOP\nNOP\nDAT #0, 1\nDAT #0, 9', 2],
    ] as const) {
      const game = solo(program);
      run(game, 1);
      expect(game.pc, program).toBe(expected);
    }
  });

  it('resolves indirect pointers relative to the pointer cell, and absolute addresses as given', () => {
    const game = solo('JMP @2\nNOP\nDAT #0, 3\nNOP\nNOP');
    run(game, 1);
    expect(game.pc).toBe(5 - 0); // pointer at 2 holds 3 -> cell 5 (beyond the 5-cell block, caught at the next fetch)
    const abs = solo('JMP =3\nNOP\nNOP\nNOP');
    run(abs, 1);
    expect(abs.pc).toBe(3);
  });
});

describe('rule violations exterminate the species', () => {
  const expectViolation = (game: ReturnType<typeof solo>, kind: string, address?: number): void => {
    const violation = game.species[0].stats.exterminated;
    expect(violation?.kind).toBe(kind);
    if (address !== undefined) expect(violation?.address).toBe(address);
    expect(game.species[0].stats.alive).toBe(0);
    expect(game.result).toMatchObject({ reason: 'last-species', winner: 2 });
    expect(eventsOf(game, 'exterminated')[0].species).toBe(1);
  };

  it('executing data is a wild transfer', () => {
    const game = solo('NOP\nDAT #0, 5');
    run(game, 5);
    expectViolation(game, 'executed-data');
    expect(game.species[0].stats.exterminated?.pc).toBe(1);
    expect(game.species[0].stats.exterminated?.op).toBe('DAT');
    expect(game.t).toBe(2);
  });

  it('running off the end of the block is a wild transfer', () => {
    const game = solo('NOP\nNOP');
    run(game, 5);
    expectViolation(game, 'pc-outside-block', 2);
  });

  it('an address outside the arena is refused, on both sides, with no wrapping', () => {
    const low = solo('JMP -5');
    run(low, 3);
    expectViolation(low, 'address-out-of-arena', -5);
    const high = solo('MOV 400, 1\nNOP');
    run(high, 3);
    expectViolation(high, 'address-out-of-arena', 400);
    const absolute = solo('JMP =9999');
    run(absolute, 3);
    expectViolation(absolute, 'address-out-of-arena', 9999);
    const pointer = solo('JMP @1\nDAT #0, 1000');
    run(pointer, 3);
    expectViolation(pointer, 'address-out-of-arena', 1001);
  });

  it('writing into free space or into an enemy cell is refused', () => {
    const free = solo('MOV #1, =150');
    run(free, 2);
    expectViolation(free, 'write-outside-own-cells', 150);
    const enemy = solo('ADD #1, =300');
    run(enemy, 2);
    expectViolation(enemy, 'write-outside-own-cells', 300);
    const djn = solo('DJN 0, =150');
    run(djn, 2);
    expectViolation(djn, 'write-outside-own-cells', 150);
    // The enemy cell was not changed.
    expect(wordAt(enemy, 300).op).toBe(OP.NOP);
  });

  it('a word that uses a number where a cell is needed is refused (it can only appear by self-modification)', () => {
    const game = solo('JMP 1\nNOP');
    game.arena.aMode[0] = MODE.IMMEDIATE;
    run(game, 2);
    expectViolation(game, 'bad-operand');
  });

  it('PROBE result cells must all be the caller own cells', () => {
    const outside = solo('PROBE =300, 5\nNOP\nNOP');
    run(outside, 2);
    expectViolation(outside, 'bad-result-cells');
    const partly = solo('PROBE =300, 2\nNOP\nNOP\nDAT');
    run(partly, 2);
    expectViolation(partly, 'bad-result-cells', 4);
  });

  it('too many instructions without an umpire call is a wild loop', () => {
    const game = solo('JMP 0', { loopLimit: 10 });
    run(game, 50);
    expectViolation(game, 'wild-loop');
    expect(game.t).toBe(11);
  });

  it('an umpire call resets the loop counter', () => {
    const game = solo('PROBE =300, 2\nJMP -1\nDAT\nDAT\nDAT', { loopLimit: 5 });
    run(game, 200);
    expect(game.result).toBeNull();
    expect(game.species[0].stats.exterminated).toBeNull();
  });

  it('an exterminated species loses all its individuals, and the other species is told it has won', () => {
    const game = makeGame({
      programs: ['NOP\nDAT', filler(30)],
      placements: [
        { species: 1, origin: 0 },
        { species: 1, origin: 100 },
        { species: 2, origin: 300 },
      ],
    });
    run(game, 10);
    expect(game.species[0].stats.alive).toBe(0);
    expect(game.individuals.size).toBe(1);
    expect(game.arena.owner[100]).toBe(0);
    expect(game.arena.ownerSpecies[0]).toBe(0);
    expect(eventsOf(game, 'control').map((e) => e.reason)).toEqual(['start', 'extermination']);
    expect(game.result?.reason).toBe('last-species');
  });
});

describe('time and the end of the game', () => {
  it('time-out gives the win to the species holding more cells', () => {
    const game = solo('JMP 0', { timeLimit: 5 });
    run(game, 100);
    expect(game.t).toBe(5);
    expect(game.result).toEqual({ reason: 'time-out', winner: 2, t: 5 });
    expect(game.current).toBeNull();
    expect(eventsOf(game, 'end')).toHaveLength(1);
  });

  it('ends on the instruction that reaches the limit, so one step of exactly the limit finishes the game', () => {
    const game = solo('JMP 0', { timeLimit: 50 });
    expect(step(game, 50).executed).toBe(50);
    expect(game.result).toEqual({ reason: 'time-out', winner: 2, t: 50 });
  });

  it('equal cells at time-out is a draw', () => {
    const game = makeGame({
      programs: [`JMP 0\n${filler(29)}`, filler(30)],
      placements: [
        { species: 1, origin: 0 },
        { species: 2, origin: 300 },
      ],
      timeLimit: 5,
    });
    run(game, 100);
    expect(game.result).toMatchObject({ reason: 'time-out', winner: 'draw' });
  });

  it('a finished game stays finished', () => {
    const game = solo('JMP 0', { timeLimit: 3 });
    run(game, 10);
    const t = game.t;
    expect(step(game, 10).executed).toBe(0);
    expect(game.t).toBe(t);
    expect(eventsOf(game, 'end')).toHaveLength(1);
  });

  it('step stops early on a requested event kind', () => {
    const game = solo('NOP\nNOP\nDAT');
    const result = step(game, 100, { stopOn: new Set(['exterminated']) });
    expect(result.stoppedOn?.kind).toBe('exterminated');
    expect(result.executed).toBe(3);
  });

});

describe('address-of mode and the built-in constants at run time', () => {
  const at = (origin: number, program: string) =>
    makeGame({
      programs: [program, filler(30)],
      placements: [
        { species: 1, origin },
        { species: 2, origin: 300 },
      ],
    });

  it('&n is the absolute address of the cell, wherever the program was placed', () => {
    for (const origin of [0, 50, 120]) {
      const game = at(origin, 'MOV &0, 3\nMOV &2, 2\nNOP\nDAT');
      run(game, 1);
      expect(wordAt(game, origin + 3).b).toBe(origin);
      run(game, 1);
      expect(wordAt(game, origin + 3).b).toBe(origin + 3);
      expect(wordAt(game, origin + 3).op).toBe(OP.DAT);
    }
  });

  it('works in ADD, SUB, SEQ and SLT, so a program can compare an address with ARENA', () => {
    const game = at(50, 'MOV #0, 5\nADD &0, 4\nSLT &0, #ARENA\nJMP 1\nDAT #0, 0\nDAT');
    run(game, 2);
    expect(wordAt(game, 55).b).toBe(51); // the address of the ADD itself
    run(game, 1);
    expect(game.pc).toBe(50 + 4); // address 52 < 400, so SLT skipped the JMP
  });

  it('gives an address outside the arena as a fault', () => {
    const game = at(0, 'MOV &500, 2\nNOP\nNOP');
    run(game, 1);
    expect(game.species[0].stats.exterminated?.kind).toBe('address-out-of-arena');
  });

  it('is refused where a cell is needed, if a program rewrites itself into that', () => {
    const game = at(0, 'JMP 1\nNOP');
    game.arena.aMode[0] = MODE.ADDRESS;
    run(game, 1);
    expect(game.species[0].stats.exterminated?.kind).toBe('bad-operand');
  });

  it('lets a program probe the last cell of the arena with ARENA, and read where its free space ends', () => {
    const game = at(0, 'PROBE =ARENA-1, 1\nDAT\nDAT\nDAT');
    run(game, 1);
    // Species 2 holds [300, 330); the last cell is free and the free run is [330, 400).
    expect(game.current?.lastProbe).toEqual({ loc: 399, bot: 330, top: 400 });
    // top as an absolute number: the stored limit plus the address of the cell it sits in.
    expect(wordAt(game, 3).b + 3).toBe(400);
  });
});