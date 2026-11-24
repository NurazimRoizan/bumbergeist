import { describe, expect, it } from 'vitest';
import { assemble, disassemble, isEmptyWord, type AssembleError } from './assemble';
import { ISA } from './isa';
import { createRng } from './rng';
import { EMPTY_WORD, MODE, OP, type Species, type Word } from './types';

const ok = (text: string, options?: Parameters<typeof assemble>[1]): Species => {
  const result = assemble(text, options);
  if (!result.ok) throw new Error(`expected success, got: ${JSON.stringify(result.errors)}`);
  return result.species;
};
const bad = (text: string, options?: Parameters<typeof assemble>[1]): readonly AssembleError[] => {
  const result = assemble(text, options);
  if (result.ok) throw new Error('expected errors');
  return result.errors;
};
const word = (op: number, aMode: number, a: number, bMode: number, b: number): Word => ({ op, aMode, a, bMode, b });

describe('assemble: instructions and modes', () => {
  it('assembles every instruction with its operands', () => {
    const species = ok(`
      DAT
      NOP
      MOV 1, 2
      ADD #1, 2
      SUB #1, 2
      JMP 3
      JZ 2, 1
      JNZ 2, #1
      DJN 2, 1
      SEQ 1, #2
      SNE 1, #2
      SLT 1, #2
      PROBE @1, 2
      KILL 1
      CLAIM @1
    `);
    expect(species.size).toBe(15);
    expect(species.words.map((w) => w.op)).toEqual(ISA.map((entry) => entry.code));
    expect(species.words[2]).toEqual(word(OP.MOV, MODE.RELATIVE, 1, MODE.RELATIVE, 2));
    expect(species.words[3]).toEqual(word(OP.ADD, MODE.IMMEDIATE, 1, MODE.RELATIVE, 2));
    expect(species.words[12]).toEqual(word(OP.PROBE, MODE.INDIRECT, 1, MODE.RELATIVE, 2));
    expect(species.words[13]).toEqual(word(OP.KILL, MODE.RELATIVE, 1, MODE.IMMEDIATE, 0));
  });

  it('reads all four operand modes, negative numbers and hex', () => {
    const species = ok('MOV #5, -3\nMOV @0x10, =7\nMOV #-0x2, +4');
    expect(species.words[0]).toEqual(word(OP.MOV, MODE.IMMEDIATE, 5, MODE.RELATIVE, -3));
    expect(species.words[1]).toEqual(word(OP.MOV, MODE.INDIRECT, 16, MODE.ABSOLUTE, 7));
    expect(species.words[2]).toEqual(word(OP.MOV, MODE.IMMEDIATE, -2, MODE.RELATIVE, 4));
  });

  it('is case-insensitive for instructions and ignores comments, blank lines and tabs', () => {
    const species = ok('; a comment\n\n\tmov\t#1 ,\t2 ; trailing\n   Nop');
    expect(species.size).toBe(2);
    expect(species.words[0]).toEqual(word(OP.MOV, MODE.IMMEDIATE, 1, MODE.RELATIVE, 2));
  });

  it('accepts DAT with zero, one or two operands', () => {
    const species = ok('DAT\nDAT 5\nDAT #1, 40\nDAT 7, #8');
    expect(species.words[0]).toEqual(EMPTY_WORD);
    expect(species.words[1]).toEqual(word(OP.DAT, MODE.IMMEDIATE, 0, MODE.RELATIVE, 5));
    expect(species.words[2]).toEqual(word(OP.DAT, MODE.IMMEDIATE, 1, MODE.RELATIVE, 40));
    expect(species.words[3]).toEqual(word(OP.DAT, MODE.RELATIVE, 7, MODE.IMMEDIATE, 8));
  });

  it('handles Windows and old Mac line endings', () => {
    expect(ok('NOP\r\nNOP\rNOP').size).toBe(3);
  });
});

describe('assemble: labels', () => {
  it('turns a label operand into a distance from the instruction that uses it', () => {
    const species = ok(`
      start: MOV 1, 2
      loop:  JMP start
             JMP end
      end:   NOP
    `);
    expect(species.words[1].a).toBe(-1); // loop is at 1, start at 0
    expect(species.words[2].a).toBe(1); // end at 3, this is word 2
  });

  it('allows a label on its own line, several labels, and forward references', () => {
    const species = ok('a:\nb: c: NOP\nJMP a\nJMP c');
    expect(species.words[1].a).toBe(-1);
    expect(species.words[2].a).toBe(-2);
  });

  it('allows label plus or minus a number, and a label in an immediate operand', () => {
    const species = ok('x: NOP\nMOV #end, x+1\nMOV x-1, 2\nend: NOP');
    expect(species.words[1]).toEqual(word(OP.MOV, MODE.IMMEDIATE, 2, MODE.RELATIVE, 0));
    expect(species.words[2]).toEqual(word(OP.MOV, MODE.RELATIVE, -3, MODE.RELATIVE, 2));
  });

  it('is case-insensitive for labels', () => {
    expect(ok('Loop: NOP\nJMP LOOP').words[1].a).toBe(-1);
  });

  it('refuses = with a label', () => {
    const errors = bad('x: NOP\nJMP =x');
    expect(errors[0].line).toBe(2);
    expect(errors[0].message).toMatch(/cannot be used with '='/);
  });

  it('reports duplicate, unknown and instruction-named labels', () => {
    expect(bad('a: NOP\na: NOP')[0]).toMatchObject({ line: 2, column: 1 });
    expect(bad('a: NOP\na: NOP')[0].message).toMatch(/already defined on line 1/);
    const unknown = bad('start: NOP\nJMP strat');
    expect(unknown[0]).toMatchObject({ line: 2, column: 5 });
    expect(unknown[0].hint).toBe('Did you mean start?');
    expect(bad('mov: NOP')[0].message).toMatch(/instruction name/);
  });
});

describe('assemble: directives', () => {
  it('reads .name, .entry and .protect', () => {
    const species = ok(`
      .name Hard Shell
      .entry go
      .protect 0-1, 3, tail
      NOP
      NOP
      go: NOP
      NOP
      tail: NOP
    `);
    expect(species.name).toBe('Hard Shell');
    expect(species.entry).toBe(2);
    expect(species.protectedOffsets).toEqual([0, 1, 3, 4]);
    expect(species.size).toBe(5);
  });

  it('defaults to entry 0, no protection and the name Untitled', () => {
    const species = ok('NOP');
    expect(species).toMatchObject({ name: 'Untitled', entry: 0, protectedOffsets: [], size: 1, source: 'NOP' });
  });

  it('accepts a numeric entry, label ranges and several .protect lines, and removes duplicates', () => {
    const species = ok('.entry 1\n.protect a-b\n.protect 0, 1\na: NOP\nb: NOP\nNOP');
    expect(species.entry).toBe(1);
    expect(species.protectedOffsets).toEqual([0, 1]);
  });

  it('rejects an entry or protected offset outside the program', () => {
    expect(bad('.entry 3\nNOP\nNOP\nNOP')[0].message).toMatch(/entry point 3 is outside/);
    expect(bad('.protect 2\nNOP\nNOP')[0].message).toMatch(/protected offset 2 is outside/);
    expect(bad('.protect 0-5\nNOP\nNOP')[0].message).toMatch(/outside the program/);
    expect(bad('.entry end\nNOP\nend:')[0].message).toMatch(/outside/);
  });

  it('rejects more protected cells than the limit, and uses the option', () => {
    const body = Array.from({ length: 30 }, () => 'NOP').join('\n');
    expect(bad(`.protect 0-20\n${body}`)[0].message).toMatch(/21 cells are protected, but the limit is 20/);
    expect(ok(`.protect 0-19\n${body}`).protectedOffsets).toHaveLength(20);
    expect(bad(`.protect 0-5\n${body}`, { protectedLimit: 5 })[0].message).toMatch(/limit is 5/);
    expect(bad(`.protect 0\n${body}`, { protectedLimit: 0 })[0].message).toMatch(/limit is 0/);
  });

  it('rejects bad directives, repeated directives and backwards ranges', () => {
    expect(bad('.entri 0\nNOP')[0]).toMatchObject({ line: 1, column: 1, hint: 'Did you mean .entry?' });
    expect(bad('.name A\n.name B\nNOP')[0]).toMatchObject({ line: 2 });
    expect(bad('.entry 0\n.entry 1\nNOP\nNOP')[0]).toMatchObject({ line: 2 });
    expect(bad('.name\nNOP')[0].message).toMatch(/needs a name/);
    expect(bad('.entry\nNOP')[0].message).toMatch(/needs a label/);
    expect(bad('.protect\nNOP')[0].message).toMatch(/needs offsets/);
    expect(bad('.protect 3-1\nNOP\nNOP\nNOP\nNOP')[0].message).toMatch(/goes backwards/);
    expect(bad('.protect 0,,1\nNOP\nNOP')[0].message).toMatch(/missing between the commas/);
    expect(bad('. entry\nNOP')[0].message).toMatch(/directive name/);
    expect(bad(`.name ${'x'.repeat(41)}\nNOP`)[0].message).toMatch(/longer than 40/);
  });
});

describe('assemble: errors', () => {
  it('suggests the closest instruction for a typo, with line and column', () => {
    const errors = bad('NOP\n   MVO 1, 2');
    expect(errors[0]).toMatchObject({ line: 2, column: 4, length: 3, hint: 'Did you mean MOV?' });
    expect(errors[0].message).toBe("Unknown instruction 'MVO'.");
  });

  it('gives no suggestion when nothing is close', () => {
    expect(bad('FROBNICATE 1')[0].hint).toBeUndefined();
  });

  it('checks the operand count', () => {
    expect(bad('MOV 1')[0].message).toBe('MOV takes 2 operands, but 1 was given.');
    expect(bad('KILL')[0].message).toBe('KILL takes 1 operand, but 0 were given.');
    expect(bad('NOP 1')[0].message).toBe('NOP takes 0 operands, but 1 was given.');
    expect(bad('DAT 1, 2, 3')[0].message).toBe('DAT takes 0 to 2 operands, but 3 were given.');
  });

  it('refuses an immediate where a cell is needed', () => {
    for (const line of ['JMP #3', 'MOV 1, #2', 'ADD 1, #2', 'DJN #1, 2', 'DJN 1, #2', 'PROBE #1, 2', 'PROBE 1, #2', 'KILL #1', 'CLAIM #1']) {
      const errors = bad(line);
      expect(errors[0].message, line).toMatch(/needs a cell here, not a number/);
    }
  });

  it('allows an immediate where a number is read', () => {
    for (const line of ['MOV #1, 2', 'ADD #1, 2', 'JZ 1, #0', 'JNZ 1, #0', 'SEQ #1, #1', 'SNE #1, #1', 'SLT #1, #1']) {
      expect(assemble(line).ok, line).toBe(true);
    }
  });

  it('reports unreadable operands and lines, missing operands and numbers out of range', () => {
    expect(bad('MOV 1 2, 3')[0].message).toMatch(/can't read the operand/);
    expect(bad('MOV 1,')[0].message).toMatch(/missing between the commas/);
    expect(bad('MOV ,1')[0].message).toMatch(/missing between the commas/);
    expect(bad('MOV 2147483648, 1')[0].message).toMatch(/too big/);
    expect(bad('MOV -2147483649, 1')[0].message).toMatch(/too big/);
    expect(assemble('MOV 2147483647, -2147483648').ok).toBe(true);
    expect(bad('12 + 3')[0].message).toMatch(/can't read this line/);
    expect(bad('MOV x+99999999999, 1\nx: NOP')[0].message).toMatch(/too big/);
  });

  it('reports an empty program', () => {
    expect(bad('')[0].message).toBe('The program is empty.');
    expect(bad('; only a comment\n.name X')[0].message).toBe('The program is empty.');
  });

  it('enforces the size cap and names the line where it is crossed', () => {
    const body = Array.from({ length: 101 }, () => 'NOP').join('\n');
    const errors = bad(body);
    expect(errors[0].message).toMatch(/101 words, but this arena allows at most 100/);
    expect(errors[0].line).toBe(101);
    expect(ok(Array.from({ length: 100 }, () => 'NOP').join('\n')).size).toBe(100);
    expect(bad('NOP\nNOP\nNOP', { sizeCap: 2 })[0].message).toMatch(/at most 2/);
    expect(ok(body, { sizeCap: 1000 }).size).toBe(101);
  });

  it('collects several errors from one program, in order of the lines, and caps the list', () => {
    const errors = bad('MVO 1, 2\nJMP #1\nKILL');
    expect(errors.map((e) => e.line)).toEqual([1, 2, 3]);
    const many = bad(Array.from({ length: 200 }, () => 'XYZ').join('\n'));
    expect(many).toHaveLength(50);
  });

  it('refuses a program with too many lines without taking long', () => {
    const errors = bad(Array.from({ length: 6000 }, () => 'NOP').join('\n'));
    expect(errors[0].message).toMatch(/more than 5000 lines/);
  });
});

describe('assemble: SIZE, ARENA and the address-of mode', () => {
  it('fills in SIZE as the number of words, wherever a number is allowed, with plus or minus', () => {
    const species = ok('MOV #SIZE, 3\nADD #SIZE-1, 3\nSUB #size+2, 3\nDAT #0, SIZE');
    expect(species.words[0].a).toBe(4);
    expect(species.words[1].a).toBe(3);
    expect(species.words[2].a).toBe(6);
    expect(species.words[3].b).toBe(4);
  });

  it('fills in ARENA from the option (default 1,000), also after =', () => {
    expect(ok('PROBE =ARENA-1, 2\nNOP\nDAT\nDAT\nDAT').words[0]).toEqual(word(OP.PROBE, MODE.ABSOLUTE, 999, MODE.RELATIVE, 2));
    expect(ok('PROBE =ARENA-1, 2\nNOP\nDAT\nDAT\nDAT', { arenaSize: 400 }).words[0].a).toBe(399);
    expect(ok('MOV #ARENA, 1\nDAT', { arenaSize: 10000 }).words[0].a).toBe(10000);
  });

  it('refuses SIZE and ARENA as label names', () => {
    expect(bad('size: NOP')[0].message).toMatch(/built-in constant/);
    expect(bad('Arena: NOP')[0].message).toMatch(/built-in constant/);
  });

  it('reads &n as the address of a cell, in value places only', () => {
    const species = ok('here: ADD &0, 3\nSEQ &2, #7\nMOV &here, 2\nDAT #0, 0');
    expect(species.words[0]).toEqual(word(OP.ADD, MODE.ADDRESS, 0, MODE.RELATIVE, 3));
    expect(species.words[1]).toEqual(word(OP.SEQ, MODE.ADDRESS, 2, MODE.IMMEDIATE, 7));
    expect(species.words[2]).toEqual(word(OP.MOV, MODE.ADDRESS, -2, MODE.RELATIVE, 2));
    expect(assemble('DAT &1, &2').ok).toBe(true);
  });

  it('refuses & where a cell is needed, and with SIZE or ARENA', () => {
    for (const line of ['JMP &1', 'MOV 1, &2', 'ADD #1, &3', 'PROBE &1, 2', 'PROBE 1, &2', 'KILL &1', 'CLAIM &1', 'DJN &1, 2']) {
      expect(bad(line)[0].message, line).toMatch(/needs a cell here, and '&' gives a number/);
    }
    expect(bad('ADD &SIZE, 1')[0].message).toMatch(/SIZE and ARENA are numbers/);
  });
});
describe('disassemble', () => {
  it('prints the canonical text of each shape', () => {
    expect(disassemble(word(OP.MOV, MODE.INDIRECT, 3, MODE.RELATIVE, 5))).toBe('MOV @3, 5');
    expect(disassemble(word(OP.ADD, MODE.IMMEDIATE, 1, MODE.ABSOLUTE, 9))).toBe('ADD #1, =9');
    expect(disassemble(word(OP.KILL, MODE.RELATIVE, -2, MODE.IMMEDIATE, 0))).toBe('KILL -2');
    expect(disassemble(word(OP.NOP, MODE.IMMEDIATE, 0, MODE.IMMEDIATE, 0))).toBe('NOP');
    expect(disassemble(word(OP.ADD, MODE.ADDRESS, 4, MODE.RELATIVE, 5))).toBe('ADD &4, 5');
    expect(disassemble(EMPTY_WORD)).toBe('DAT #0, #0');
    expect(disassemble(word(99, MODE.IMMEDIATE, 1, MODE.RELATIVE, 2))).toBe('??? #1, 2');
  });

  it('round-trips every instruction in every operand mode', () => {
    const modes = [MODE.IMMEDIATE, MODE.RELATIVE, MODE.INDIRECT, MODE.ABSOLUTE, MODE.ADDRESS];
    let checked = 0;
    for (const info of ISA) {
      const aModes = info.a === null ? [MODE.IMMEDIATE] : modes;
      const bModes = info.b === null ? [MODE.IMMEDIATE] : modes;
      for (const aMode of aModes) {
        for (const bMode of bModes) {
          const original = word(info.code, aMode, info.a === null ? 0 : -7, bMode, info.b === null ? 0 : 12);
          const text = disassemble(original);
          const result = assemble(text);
          if (!result.ok) {
            // Only combinations the language refuses (an immediate cell operand) may fail.
            expect(info.a === 'address' || info.a === 'write' || info.b === 'address' || info.b === 'write', text).toBe(true);
            continue;
          }
          expect(result.species.words[0], text).toEqual(original);
          expect(disassemble(result.species.words[0])).toBe(text);
          checked += 1;
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it('recognises the empty word', () => {
    expect(isEmptyWord(EMPTY_WORD)).toBe(true);
    expect(isEmptyWord(word(OP.DAT, MODE.IMMEDIATE, 0, MODE.RELATIVE, 0))).toBe(false);
    expect(isEmptyWord(word(OP.NOP, MODE.IMMEDIATE, 0, MODE.IMMEDIATE, 0))).toBe(false);
  });
});

describe('assemble: robustness', () => {
  it('never throws on random text, and every success has consistent fields', () => {
    const rng = createRng(99);
    const pieces = ['MOV', 'ADD', 'DAT', 'JMP', 'PROBE', 'KILL', 'CLAIM', '.entry', '.protect', '.name', ',', ':', ';', '#', '@', '=', '-', '+', '0x', '12', 'foo', ' ', '\n', '\t', '(', '!', '.', 'x:', '9999999999'];
    for (let i = 0; i < 3000; i += 1) {
      let text = '';
      const count = rng.int(25);
      for (let j = 0; j < count; j += 1) text += pieces[rng.int(pieces.length)] + (rng.int(2) === 0 ? ' ' : '');
      const result = assemble(text);
      if (result.ok) {
        expect(result.species.words).toHaveLength(result.species.size);
        expect(result.species.entry).toBeLessThan(result.species.size);
        for (const offset of result.species.protectedOffsets) expect(offset).toBeLessThan(result.species.size);
      } else {
        expect(result.errors.length).toBeGreaterThan(0);
        for (const error of result.errors) {
          expect(error.line).toBeGreaterThanOrEqual(1);
          expect(error.column).toBeGreaterThanOrEqual(1);
          expect(error.message.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('assembles Vyssotsky-style copy loop in four instructions', () => {
    const species = ok(`
      .name copy loop
      loop: MOV @src, @dst
            ADD #1, src
            ADD #1, dst
            DJN loop, cnt
      src:  DAT #0, 0
      dst:  DAT #0, 0
      cnt:  DAT #0, 4
    `);
    expect(species.size).toBe(7);
    expect(species.words[3]).toEqual(word(OP.DJN, MODE.RELATIVE, -3, MODE.RELATIVE, 3));
  });
});
