import { isCorpse } from '../../../core/darwin';
import type { Game } from '../../../core/darwin';
import type { Block } from './strips';

/**
 * What the arena drawing needs to know, taken from a game in one pass (design 8). Plain data, so the drawing and its
 * tests do not depend on the engine's insides.
 */
export interface ArenaView {
  readonly size: number;
  readonly blocks: readonly Block[];
  /** 1 where a live individual's cell is protected. */
  readonly protectedCells: Uint8Array;
  /** 1 where a free cell still holds a dead individual's words (D-J). */
  readonly corpses: Uint8Array;
  /** The cell the individual in control runs next, or null when the game is over. */
  readonly pc: number | null;
  readonly controlId: number | null;
}

export const viewOfGame = (game: Game): ArenaView => {
  const size = game.arena.size;
  const protectedCells = new Uint8Array(size);
  const corpses = new Uint8Array(size);
  const blocks: Block[] = [];
  for (const individual of game.individuals.values()) {
    const runtime = game.species[individual.species - 1];
    blocks.push({ id: individual.id, slot: individual.species - 1, origin: individual.origin, size: runtime.def.size });
    for (let offset = 0; offset < runtime.def.size; offset += 1) {
      if (runtime.protectedMask[offset] === 1) protectedCells[individual.origin + offset] = 1;
    }
  }
  for (let cell = 0; cell < size; cell += 1) if (game.arena.owner[cell] === 0 && isCorpse(game, cell)) corpses[cell] = 1;
  blocks.sort((a, b) => a.origin - b.origin);
  return {
    size,
    blocks,
    protectedCells,
    corpses,
    pc: game.current === null ? null : game.pc,
    controlId: game.current === null ? null : game.current.id,
  };
};
