import { describe, expect, it } from 'vitest';
import { compile, presetBrain } from '../../core/darwin';
import { blockAtLine, lineInstruction } from './codeViewModel';

describe('code view helpers', () => {
  it('finds the instruction of a line', () => {
    expect(lineInstruction('       ADD #7, ptr')).toBe('ADD');
    expect(lineInstruction('copy3: MOV @src3, @dst3')).toBe('MOV');
    expect(lineInstruction('ptr:   DAT #0, 3')).toBe('DAT');
    expect(lineInstruction('; Look around')).toBeNull();
    expect(lineInstruction('end1:')).toBeNull();
    expect(lineInstruction('.name X')).toBeNull();
  });

  it('picks the innermost block of a line', () => {
    const result = compile(presetBrain('replicator'), { protectedLimit: 20, sizeCap: 100 });
    if (!result.ok) throw new Error('replicator');
    const lines = result.text.split('\n');
    const kill = lines.findIndex((line) => line.includes('KILL @ptr')) + 1;
    expect(blockAtLine(result.map, kill)).toBe('b5'); // the Attack inside the second If (b1 look, b2 if, b3 copy, b4 if, b5 attack)
    expect(blockAtLine(result.map, 1)).toBeNull();
  });
});
