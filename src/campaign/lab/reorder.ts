import { DIRECTIONS, getSticker } from '../../core';
import type { BeltEntry, StickerType } from '../../core';
import type { LessonMatch } from '../../store/lessonMatch';
import { playBelt } from './search';

/**
 * "Does the ORDER of the stickers matter here?" (decision D82). For a set of stickers, plays every order and every
 * direction of each directional sticker, and counts the winning belts per order. A level that needs a re-order has
 * zero wins for the default order and some for another. Pure; each count is exact (every direction combination).
 */

export interface OrderWins {
  readonly order: readonly StickerType[];
  /** How many of the `total` direction combinations win. */
  readonly wins: number;
  readonly total: number;
}

/** Every belt that uses `order` once each, with each directional sticker in each of its four directions. */
export function beltsForOrder(order: readonly StickerType[]): BeltEntry[][] {
  let belts: BeltEntry[][] = [[]];
  for (const type of order) {
    const sticker = getSticker(type);
    const options: BeltEntry[] = sticker.directional
      ? DIRECTIONS.map((direction) => ({ type, direction }))
      : [{ type, direction: sticker.direction }];
    belts = belts.flatMap((prefix) => options.map((entry) => [...prefix, entry]));
  }
  return belts;
}

/** Wins for one order. */
export function winsForOrder(match: LessonMatch, order: readonly StickerType[]): OrderWins {
  const belts = beltsForOrder(order);
  let wins = 0;
  for (const belt of belts) {
    const played = playBelt(match, belt);
    if (played !== null && played !== 'rejected') wins++;
  }
  return { order, wins, total: belts.length };
}

/** Every ordering of `types` (each used once). The first one is `types` itself. */
export function orderings(types: readonly StickerType[]): StickerType[][] {
  if (types.length <= 1) return [[...types]];
  const out: StickerType[][] = [];
  types.forEach((type, i) => {
    const rest = [...types.slice(0, i), ...types.slice(i + 1)];
    for (const tail of orderings(rest)) out.push([type, ...tail]);
  });
  return out;
}

/** The wins of every ordering of `types`; the first entry is the order as given (the default order). */
export function winsByOrder(match: LessonMatch, types: readonly StickerType[]): OrderWins[] {
  return orderings(types).map((order) => winsForOrder(match, order));
}
