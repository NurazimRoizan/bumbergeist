import { describe, expect, it } from 'vitest';
import { assemble, createGame, step } from '../../core/darwin';
import type { Species } from '../../core/darwin';
import { arenaText, cellChar } from './arenaText';

const species = (text: string): Species => {
  const result = assemble(text, { sizeCap: 2000 });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.species;
};

const game = () =>
  createGame(
    {
      species: [species('.protect 0\nPROBE =20, 2\nKILL =20\nDAT\nDAT\nDAT'), species('.protect 1\nNOP\nNOP\nNOP\nNOP\nNOP\nNOP')],
      arenaSize: 60,
      protectedLimit: 20,
      timeLimit: 1000,
      loopLimit: 100,
      seed: 1,
    },
    [
      { species: 1, origin: 0 },
      { species: 2, origin: 20 },
    ],
  );

describe('arenaText', () => {
  it('draws each cell and marks protection, control, free cells and corpses', () => {
    const g = game();
    expect(cellChar(g, 0)).toBe('*'); // species 1 has control at its entry
    expect(cellChar(g, 1)).toBe('a');
    expect(cellChar(g, 20)).toBe('b');
    expect(cellChar(g, 21)).toBe('B');
    expect(cellChar(g, 10)).toBe('.');
    step(g, 2); // species 1 probes cell 20 (unprotected) and kills species 2
    expect(g.result?.winner).toBe(1);
    expect(cellChar(g, 20)).toBe(':');
    expect(cellChar(g, 0)).toBe('A');
  });

  it('starts every row with the address of its first cell, padded', () => {
    const lines = arenaText(game(), 25).split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(` 0 *aaaa${'.'.repeat(15)}bBbbb`);
    expect(lines[1]).toBe(`25 b${'.'.repeat(24)}`);
    expect(lines[2]).toBe('50 ..........');
  });
});
