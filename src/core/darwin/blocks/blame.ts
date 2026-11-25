import { placeIndividuals } from '../setup';
import type { Game } from '../state';
import type { Violation } from '../types';
import type { BlockMap } from './compile';

/**
 * The block that was running when a species was removed for breaking a rule (design 7.5), or null when it was
 * plumbing, data, or outside the block.
 */
export const blockOfViolation = (map: BlockMap, violation: Pick<Violation, 'pc'>, origin: number): string | null => {
  const offset = violation.pc - origin;
  return offset >= 0 && offset < map.words.length ? map.words[offset] : null;
};

/**
 * Where an individual started, live or dead, or null. The engine removes every individual of an exterminated species,
 * so this is worked out from the record instead: individuals are numbered in start-up order (the seeded placement,
 * which depends only on the config), and every copy is a `claim` event with its number and origin. A claim dropped
 * by the event cap gives null.
 */
export const originOf = (game: Game, individual: number): number | null => {
  const placements = placeIndividuals(game.config);
  if (individual < placements.length) return placements[individual]?.origin ?? null;
  for (const event of game.events) if (event.kind === 'claim' && event.child === individual) return event.origin;
  return null;
};

/** The block of `species` that broke a rule in this game, with the violation, or null when it broke none. */
export const blameBlock = (game: Game, species: number, map: BlockMap): { readonly blockId: string | null; readonly violation: Violation } | null => {
  const violation = game.species[species - 1]?.stats.exterminated ?? null;
  if (violation === null) return null;
  const origin = originOf(game, violation.individual);
  return { blockId: origin === null ? null : blockOfViolation(map, violation, origin), violation };
};
