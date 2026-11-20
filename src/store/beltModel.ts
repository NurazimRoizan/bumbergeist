import { getSticker, isDirection, MAX_BELT_LENGTH, MIN_BELT_LENGTH, STICKER_TYPES } from '../core';
import type { BeltEntry, Direction, SimulationState, SpeciesId, StickerType } from '../core';
import type { ActiveOpponentId, OpponentId } from './useGameStore';

/** Pure helpers behind the Sticker Belt UI. No React, no store access. */

/** The Belt always shows this many slots. */
export const SLOT_COUNT = MAX_BELT_LENGTH;

/** A belt entry with the sticker's default direction. */
export const defaultEntry = (type: StickerType): BeltEntry => ({
  type,
  direction: getSticker(type).direction,
});

/** Several types as entries with default directions. */
export const entriesOfTypes = (types: readonly StickerType[]): BeltEntry[] => types.map(defaultEntry);

export interface SlotModel {
  /** 1-based run order shown on the slot. */
  position: number;
  /** Null for an empty slot. */
  type: StickerType | null;
  /** The chosen direction for a directional sticker; null for empty or direction-free slots. */
  direction: Direction | null;
}

/** Always `SLOT_COUNT` entries; stickers fill from the left. */
export const buildSlots = (entries: readonly BeltEntry[]): SlotModel[] =>
  Array.from({ length: SLOT_COUNT }, (_, i) => {
    const entry = entries[i];
    return {
      position: i + 1,
      type: entry?.type ?? null,
      direction: entry && getSticker(entry.type).directional ? entry.direction : null,
    };
  });

export const canAddSticker = (length: number): boolean => length < MAX_BELT_LENGTH;

export const canRemoveSticker = (length: number): boolean => length > MIN_BELT_LENGTH;

export const critterSizeText = (length: number): string =>
  `Critter Size: ${length} ${length === 1 ? 'Tile' : 'Tiles'}`;

export const hasHammer = (entries: readonly { readonly type: StickerType }[]): boolean =>
  entries.some((entry) => entry.type === 'BONK_HAMMER');

const ENTRY_SEPARATOR = ',';
const DIRECTION_SEPARATOR = ':';

/**
 * A belt as a single string, so selectors can return a primitive. Directional
 * stickers carry their direction: `PEEK_HOP:RIGHT,BONK_HAMMER,CLONE_EGG:DOWN`.
 */
export const toBeltKey = (entries: readonly BeltEntry[]): string =>
  entries
    .map((entry) =>
      getSticker(entry.type).directional ? `${entry.type}${DIRECTION_SEPARATOR}${entry.direction}` : entry.type,
    )
    .join(ENTRY_SEPARATOR);

/**
 * Inverse of `toBeltKey`. Unknown sticker names are dropped; a missing or
 * invalid direction falls back to the sticker's default, so no cast is needed.
 */
export const parseBeltKey = (key: string): BeltEntry[] => {
  if (key === '') return [];
  return key.split(ENTRY_SEPARATOR).flatMap((part): BeltEntry[] => {
    const [name = '', rawDirection = ''] = part.split(DIRECTION_SEPARATOR);
    const type = STICKER_TYPES.find((t) => t === name);
    if (type === undefined) return [];
    const sticker = getSticker(type);
    if (!sticker.directional) return [{ type, direction: sticker.direction }];
    return [{ type, direction: isDirection(rawDirection) ? rawDirection : sticker.direction }];
  });
};

/**
 * The belt slot the next-acting Critter of `species` will run, or null when
 * none is alive. All Critters of a species share one belt, so `pc` is always a
 * valid slot index.
 */
export const nextSlotIndex = (sim: SimulationState, species: SpeciesId = 'PLAYER'): number | null => {
  for (const id of sim.turnQueue) {
    const critter = sim.critters[id];
    if (critter && critter.species === species) return critter.pc;
  }
  return null;
};

/** Swaps the entry at `from` with its direct neighbor at `to`. Anything else returns an unchanged copy. */
export const moveSticker = <T>(items: readonly T[], from: number, to: number): T[] => {
  const next = [...items];
  const a = items[from];
  const b = items[to];
  const inRange = (i: number): boolean => Number.isInteger(i) && i >= 0 && i < items.length;
  if (!inRange(from) || !inRange(to) || Math.abs(from - to) !== 1 || a === undefined || b === undefined) {
    return next;
  }
  next[from] = b;
  next[to] = a;
  return next;
};

export const appendSticker = <T>(items: readonly T[], item: T): T[] => [...items, item];

export const removeAt = <T>(items: readonly T[], index: number): T[] =>
  items.filter((_, i) => i !== index);

/** Sets the direction of a directional slot. Direction-free or out-of-range slots return an unchanged copy. */
export const setDirectionAt = (
  entries: readonly BeltEntry[],
  index: number,
  direction: Direction,
): BeltEntry[] =>
  entries.map((entry, i) =>
    i === index && getSticker(entry.type).directional ? { type: entry.type, direction } : entry,
  );

/** Inserts `item` at `index` (clamped to 0..length); later items shift right. */
export const insertAt = <T>(items: readonly T[], index: number, item: T): T[] => {
  const at = Number.isInteger(index) ? Math.min(Math.max(index, 0), items.length) : items.length;
  return [...items.slice(0, at), item, ...items.slice(at)];
};

/**
 * Takes the item at `from` out and puts it back so it ends up at index `to` (others shift).
 * Out-of-range or equal indexes return an unchanged copy.
 */
export const moveToIndex = <T>(items: readonly T[], from: number, to: number): T[] => {
  const inRange = (i: number): boolean => Number.isInteger(i) && i >= 0 && i < items.length;
  const item = items[from];
  if (!inRange(from) || !inRange(to) || from === to || item === undefined) return [...items];
  const without = items.filter((_, i) => i !== from);
  return [...without.slice(0, to), item, ...without.slice(to)];
};

const LEVEL_ORDER: readonly ActiveOpponentId[] = ['L1', 'L2', 'L3', 'L4'];

/** The level after `id`, or null after the last level and in the Custom Sandbox. */
export const nextLevelId = (id: ActiveOpponentId): OpponentId | null => {
  const i = LEVEL_ORDER.indexOf(id);
  const next = i === -1 ? undefined : LEVEL_ORDER[i + 1];
  return next === undefined || next === 'LESSON' || next === 'CAMPAIGN' ? null : next;
};
