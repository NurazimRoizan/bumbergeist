import {
  getSticker,
  isDirection,
  isPeekType,
  MAX_BELT_LENGTH,
  MAX_PEEK_PATIENCE,
  MIN_BELT_LENGTH,
  MIN_PEEK_PATIENCE,
  STICKER_TYPES,
} from '../core';
import type { BeltEntry, Direction, SimulationState, SpeciesId, StickerType } from '../core';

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
  /** The peek slot's own tries; null when it uses the Critter's default, and for every other sticker. */
  patience: number | null;
  /** True for a slot past the belt limit of a daily puzzle (D98): shown locked, never filled. */
  locked: boolean;
}

/** Always `SLOT_COUNT` entries; stickers fill from the left. Slots from `limit` on are locked (a daily puzzle's belt limit). */
export const buildSlots = (entries: readonly BeltEntry[], limit: number = SLOT_COUNT): SlotModel[] =>
  Array.from({ length: SLOT_COUNT }, (_, i) => {
    const entry = entries[i];
    return {
      position: i + 1,
      type: entry?.type ?? null,
      direction: entry && getSticker(entry.type).directional ? entry.direction : null,
      patience: entry && isPeekType(entry.type) ? (entry.patience ?? null) : null,
      locked: i >= limit,
    };
  });

/** Whether one more sticker fits; `limit` is a daily puzzle's belt limit (default: the engine's 6). */
export const canAddSticker = (length: number, limit: number = MAX_BELT_LENGTH): boolean => length < Math.min(limit, MAX_BELT_LENGTH);

export const canRemoveSticker = (length: number): boolean => length > MIN_BELT_LENGTH;

export const critterSizeText = (length: number): string =>
  `Critter Size: ${length} ${length === 1 ? 'Tile' : 'Tiles'}`;

export const hasHammer = (entries: readonly { readonly type: StickerType }[]): boolean =>
  entries.some((entry) => entry.type === 'BONK_HAMMER');

const ENTRY_SEPARATOR = ',';
const DIRECTION_SEPARATOR = ':';
const PATIENCE_SEPARATOR = '~';

export const isValidTries = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= MIN_PEEK_PATIENCE && value <= MAX_PEEK_PATIENCE;

/**
 * A belt as a single string, so selectors can return a primitive. Directional
 * stickers carry their direction: `PEEK_HOP:RIGHT,BONK_HAMMER,CLONE_EGG:DOWN`. A peek with its own tries adds `~N`
 * (`PEEK_HOP:RIGHT~5`, `PEEK_SPIN~3`); without one the key is what it always was.
 */
export const toBeltKey = (entries: readonly BeltEntry[]): string =>
  entries
    .map((entry) => {
      const base = getSticker(entry.type).directional ? `${entry.type}${DIRECTION_SEPARATOR}${entry.direction}` : entry.type;
      return isPeekType(entry.type) && entry.patience !== undefined ? `${base}${PATIENCE_SEPARATOR}${entry.patience}` : base;
    })
    .join(ENTRY_SEPARATOR);

/**
 * Inverse of `toBeltKey`. Unknown sticker names are dropped; a missing or
 * invalid direction falls back to the sticker's default, so no cast is needed. An invalid or misplaced `~N` is ignored.
 */
export const parseBeltKey = (key: string): BeltEntry[] => {
  if (key === '') return [];
  return key.split(ENTRY_SEPARATOR).flatMap((part): BeltEntry[] => {
    const [body = '', rawPatience = ''] = part.split(PATIENCE_SEPARATOR);
    const [name = '', rawDirection = ''] = body.split(DIRECTION_SEPARATOR);
    const type = STICKER_TYPES.find((t) => t === name);
    if (type === undefined) return [];
    const sticker = getSticker(type);
    const tries = /^\d{1,2}$/.test(rawPatience) ? Number(rawPatience) : null;
    const own = isPeekType(type) && isValidTries(tries) ? { patience: tries } : {};
    if (!sticker.directional) return [{ type, direction: sticker.direction, ...own }];
    return [{ type, direction: isDirection(rawDirection) ? rawDirection : sticker.direction, ...own }];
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

/** Sets the direction of a directional slot (its own tries stay). Direction-free or out-of-range slots return an unchanged copy. */
export const setDirectionAt = (
  entries: readonly BeltEntry[],
  index: number,
  direction: Direction,
): BeltEntry[] =>
  entries.map((entry, i) =>
    i === index && getSticker(entry.type).directional ? { ...entry, direction } : entry,
  );

/**
 * Sets the own tries of a peek slot. A value equal to `defaultTries` (the Critter's default), or null, removes the slot's own
 * value, so the belt goes back to what it was. Other stickers, out-of-range indexes and invalid values return an unchanged copy.
 */
export const setPatienceAt = (
  entries: readonly BeltEntry[],
  index: number,
  misses: number | null,
  defaultTries: number,
): BeltEntry[] =>
  entries.map((entry, i) => {
    if (i !== index || !isPeekType(entry.type)) return entry;
    if (misses === null || misses === defaultTries) return { type: entry.type, direction: entry.direction };
    return isValidTries(misses) ? { type: entry.type, direction: entry.direction, patience: misses } : entry;
  });

/**
 * Whether the popup of a slot shows the tries stepper: a peek sticker, in a match the player can edit. Tutorial lessons
 * (opponentId 'LESSON') keep their fixed belts and get none.
 */
export const canEditTries = (type: StickerType | null, opponentId: string): boolean =>
  type !== null && isPeekType(type) && opponentId !== 'LESSON';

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

