import { describe, expect, it } from 'vitest';
import { ISA, OP_COUNT, opInfoByCode, opInfoByName } from './isa';
import { EMPTY_WORD, MODE, MODE_PREFIX, OP, OP_NAMES, sizeCap } from './types';

describe('instruction table', () => {
  it('has one entry per opcode, in opcode order, with unique names', () => {
    expect(ISA).toHaveLength(OP_NAMES.length);
    expect(OP_COUNT).toBe(15);
    ISA.forEach((entry, index) => {
      expect(entry.code).toBe(index);
      expect(entry.name).toBe(OP_NAMES[index]);
      expect(OP[entry.name]).toBe(index);
    });
    expect(new Set(ISA.map((entry) => entry.name)).size).toBe(ISA.length);
  });

  it('looks up by name without regard to case, and by code', () => {
    expect(opInfoByName('mov')?.code).toBe(OP.MOV);
    expect(opInfoByName('Probe')?.umpire).toBe(true);
    expect(opInfoByName('MVO')).toBeUndefined();
    expect(opInfoByCode(OP.CLAIM)?.name).toBe('CLAIM');
    expect(opInfoByCode(-1)).toBeUndefined();
    expect(opInfoByCode(15)).toBeUndefined();
    expect(opInfoByCode(1.5)).toBeUndefined();
  });

  it('keeps operand roles consistent with the operand count', () => {
    for (const entry of ISA) {
      expect(entry.minOperands).toBeLessThanOrEqual(entry.maxOperands);
      if (entry.maxOperands === 0) {
        expect(entry.a).toBeNull();
        expect(entry.b).toBeNull();
      }
      if (entry.maxOperands === 1) {
        expect(entry.a).not.toBeNull();
        expect(entry.b).toBeNull();
      }
      if (entry.maxOperands === 2) {
        expect(entry.a).not.toBeNull();
        expect(entry.b).not.toBeNull();
      }
    }
  });

  it('marks exactly the three umpire calls', () => {
    expect(ISA.filter((entry) => entry.umpire).map((entry) => entry.name)).toEqual(['PROBE', 'KILL', 'CLAIM']);
  });

  it('never lets an instruction write through an immediate operand', () => {
    for (const entry of ISA) {
      if (entry.name === 'DAT') continue;
      for (const role of [entry.a, entry.b]) {
        expect(['value', 'address', 'write', null]).toContain(role);
      }
    }
    expect(opInfoByName('MOV')?.b).toBe('write');
    expect(opInfoByName('DJN')?.b).toBe('write');
    expect(opInfoByName('PROBE')?.b).toBe('write');
  });
});

describe('basic types', () => {
  it('has four modes with their source prefixes', () => {
    expect(MODE_PREFIX[MODE.IMMEDIATE]).toBe('#');
    expect(MODE_PREFIX[MODE.RELATIVE]).toBe('');
    expect(MODE_PREFIX[MODE.INDIRECT]).toBe('@');
    expect(MODE_PREFIX[MODE.ABSOLUTE]).toBe('=');
  });

  it('has a frozen empty word that is DAT #0, #0', () => {
    expect(EMPTY_WORD).toEqual({ op: OP.DAT, aMode: MODE.IMMEDIATE, a: 0, bMode: MODE.IMMEDIATE, b: 0 });
    expect(Object.isFrozen(EMPTY_WORD)).toBe(true);
  });

  it('scales the size cap with the arena (requirement 3.2)', () => {
    expect(sizeCap(1000)).toBe(100);
    expect(sizeCap(400)).toBe(40);
    expect(sizeCap(10000)).toBe(1000);
    expect(sizeCap(100000)).toBe(2000);
  });
});
