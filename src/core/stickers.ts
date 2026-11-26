import { DIRECTIONS } from './address';
import type { BeltEntry, Direction, Result, Sticker, StickerType } from './types';

export const MIN_BELT_LENGTH = 2;
export const MAX_BELT_LENGTH = 6;

/** Tries a Peek puts up with: misses in a row before the belt moves on (1 to 16). Defined here because state.ts imports this file. */
export const MIN_PEEK_PATIENCE = 1;
export const MAX_PEEK_PATIENCE = 16;

/** Direction stored on stickers that have none; rules ignore it and the UI hides it. */
const CANONICAL_DIRECTION: Direction = 'UP';

export const STICKER_CATALOG: Readonly<Record<StickerType, Sticker>> = {
  PEEK_HOP: {
    id: 'PEEK_HOP',
    type: 'PEEK_HOP',
    emoji: '👀',
    name: 'Frog Peek',
    tooltip: 'Looks at the tile 2 steps from your head, the way you pick. Nothing there? It tries 2 steps further next time!',
    offsetStep: 2,
    directional: true,
    direction: 'RIGHT',
  },
  PEEK_FAR: {
    id: 'PEEK_FAR',
    type: 'PEEK_FAR',
    emoji: '🔭',
    name: 'Far Scope',
    tooltip: 'Looks at the tile 5 steps from your head, the way you pick. Nothing there? It tries 5 steps further next time, round the board!',
    offsetStep: 5,
    directional: true,
    direction: 'RIGHT',
  },
  PEEK_SPIN: {
    id: 'PEEK_SPIN',
    type: 'PEEK_SPIN',
    emoji: '🌀',
    name: 'Dizzy Peek',
    tooltip: 'Checks the 4 tiles touching your head!',
    directional: false,
    direction: CANONICAL_DIRECTION,
  },
  BONK_HAMMER: {
    id: 'BONK_HAMMER',
    type: 'BONK_HAMMER',
    emoji: '🔨',
    name: 'Mega Bonk',
    tooltip: 'Smashes a Spotted (!) bad guy off the board, if it is within 3 tiles!',
    directional: false,
    direction: CANONICAL_DIRECTION,
  },
  CLONE_EGG: {
    id: 'CLONE_EGG',
    type: 'CLONE_EGG',
    emoji: '🥚',
    name: 'Clone Egg',
    tooltip: 'Hatches a new baby copy of your Critter, on the side you pick!',
    directional: true,
    direction: 'RIGHT',
  },
  SHELL_HIDE: {
    id: 'SHELL_HIDE',
    type: 'SHELL_HIDE',
    emoji: '🛡️',
    name: 'Hidey Shell',
    tooltip: 'Hides in a shell and wipes off any (!) Target on you!',
    directional: false,
    direction: CANONICAL_DIRECTION,
  },
  BOOT_SLIDE: {
    id: 'BOOT_SLIDE',
    type: 'BOOT_SLIDE',
    emoji: '🚀',
    name: 'Rocket Hop',
    tooltip: 'Walks your Critter 1 tile in the way you pick!',
    directional: true,
    direction: 'LEFT',
  },
  BOOT_CHASE: {
    id: 'BOOT_CHASE',
    type: 'BOOT_CHASE',
    emoji: '🦘',
    name: 'Chase Hop',
    tooltip: 'Hops 1 tile closer to the bad guy you spotted! Mega Bonk only reaches 3 tiles.',
    directional: false,
    direction: CANONICAL_DIRECTION,
  },
};

export const STICKER_TYPES: readonly StickerType[] = [
  'PEEK_HOP',
  'PEEK_FAR',
  'PEEK_SPIN',
  'BONK_HAMMER',
  'CLONE_EGG',
  'SHELL_HIDE',
  'BOOT_SLIDE',
  'BOOT_CHASE',
];

/** The stickers that search, and so the only ones that can carry their own tries. */
export const PEEK_TYPES: readonly StickerType[] = ['PEEK_HOP', 'PEEK_FAR', 'PEEK_SPIN'];

export const isPeekType = (type: StickerType): boolean => PEEK_TYPES.includes(type);

/** The catalog entry for a type, carrying its default direction. */
export const getSticker = (type: StickerType): Sticker => STICKER_CATALOG[type];

export const isDirection = (value: string): value is Direction =>
  DIRECTIONS.some((direction) => direction === value);

/**
 * Builds a belt from sticker types (default directions) and/or entries with a
 * chosen direction. Non-directional stickers always get the canonical
 * direction. Does not validate length; use `validateBelt`.
 */
export const makeBelt = (items: readonly (StickerType | BeltEntry)[]): Sticker[] =>
  items.map((item) => {
    const catalog = getSticker(typeof item === 'string' ? item : item.type);
    if (typeof item === 'string') return catalog;
    // Own tries are kept for peeks only. A spread when present, so catalog objects are reused when there is nothing to add.
    const patience = isPeekType(catalog.type) ? item.patience : undefined;
    const changesDirection = catalog.directional && item.direction !== catalog.direction;
    if (!changesDirection && patience === undefined) return catalog;
    return {
      ...catalog,
      ...(changesDirection ? { direction: item.direction } : {}),
      ...(patience === undefined ? {} : { patience }),
    };
  });

/** A belt back as plain data (type and direction per slot; own tries only on slots that have them, so old belts compare equal). */
export const entriesOf = (belt: readonly Sticker[]): BeltEntry[] =>
  belt.map((sticker) =>
    sticker.patience === undefined
      ? { type: sticker.type, direction: sticker.direction }
      : { type: sticker.type, direction: sticker.direction, patience: sticker.patience },
  );

/** Returns the belt unchanged when its length is 2..6 and every direction and own tries value is valid, else a typed error. */
export const validateBelt = (belt: readonly Sticker[]): Result<readonly Sticker[]> => {
  if (belt.length < MIN_BELT_LENGTH) {
    return { ok: false, error: { code: 'BELT_TOO_SHORT', length: belt.length } };
  }
  if (belt.length > MAX_BELT_LENGTH) {
    return { ok: false, error: { code: 'BELT_TOO_LONG', length: belt.length } };
  }
  const bad = belt.findIndex((sticker) => !isDirection(sticker.direction));
  if (bad !== -1) return { ok: false, error: { code: 'BELT_BAD_DIRECTION', index: bad } };
  const badPatience = belt.findIndex(
    (sticker) =>
      sticker.patience !== undefined &&
      (!Number.isInteger(sticker.patience) || sticker.patience < MIN_PEEK_PATIENCE || sticker.patience > MAX_PEEK_PATIENCE),
  );
  if (badPatience !== -1) return { ok: false, error: { code: 'BELT_BAD_PATIENCE', index: badPatience } };
  return { ok: true, value: belt };
};
