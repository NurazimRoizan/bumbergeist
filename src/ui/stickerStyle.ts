import type { StickerType } from '../core';

/**
 * Sticker families, used for the card/slot color so stickers can be told apart without reading.
 * The color itself lives in CSS (`--cat-*` in src/index.css).
 */
export type StickerCategory = 'see' | 'hit' | 'move' | 'make' | 'protect';

/** Exhaustive on purpose: adding a sticker type to the core catalog fails to compile until it is styled here. */
export const STICKER_CATEGORY: Readonly<Record<StickerType, StickerCategory>> = {
  PEEK_HOP: 'see',
  PEEK_FAR: 'see',
  PEEK_SPIN: 'see',
  BONK_HAMMER: 'hit',
  CLONE_EGG: 'make',
  SHELL_HIDE: 'protect',
  BOOT_SLIDE: 'move',
  BOOT_CHASE: 'move',
};

export const categoryOf = (type: StickerType): StickerCategory => STICKER_CATEGORY[type];
