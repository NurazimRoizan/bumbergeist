import { isCorpse } from '../../core/darwin';
import type { Game } from '../../core/darwin';

/**
 * The arena as plain text, for the bare-bones screen (darwin-1961 task 3.3) and as a fallback view. One character
 * per cell: `.` free, `:` free but holding a dead individual's code, a letter per species (`a` for species 1,
 * `b` for species 2 ...), upper case for a protected cell, and `*` where the individual in control is running.
 * Each row starts with the address of its first cell, so it is clear that rows are a display wrap only.
 */
export const SPECIES_LETTERS = 'abcd';

export const cellChar = (game: Game, cell: number): string => {
  if (game.current !== null && cell === game.pc) return '*';
  const species = game.arena.ownerSpecies[cell];
  if (species === 0) return isCorpse(game, cell) ? ':' : '.';
  const owner = game.individuals.get(game.arena.owner[cell] - 1);
  const letter = SPECIES_LETTERS[species - 1] ?? '?';
  if (owner === undefined) return letter;
  return game.species[species - 1].protectedMask[cell - owner.origin] === 1 ? letter.toUpperCase() : letter;
};

export const arenaText = (game: Game, columns = 50): string => {
  const size = game.arena.size;
  const width = String(size - 1).length;
  const lines: string[] = [];
  for (let start = 0; start < size; start += columns) {
    let row = '';
    for (let cell = start; cell < Math.min(size, start + columns); cell += 1) row += cellChar(game, cell);
    lines.push(`${String(start).padStart(width, ' ')} ${row}`);
  }
  return lines.join('\n');
};
