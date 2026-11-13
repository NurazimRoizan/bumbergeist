import type { Direction, StickerType } from '../core';

export const DIRECTION_WORD: Readonly<Record<Direction, string>> = {
  UP: 'up',
  RIGHT: 'right',
  DOWN: 'down',
  LEFT: 'left',
};


/** What a direction button says for a sticker, e.g. "Look up" for a Peek. Others use "Face". */
export const DIRECTION_VERB: Readonly<Partial<Record<StickerType, string>>> = {
  PEEK_HOP: 'Look',
  PEEK_FAR: 'Look',
  CLONE_EGG: 'Hatch',
  BOOT_SLIDE: 'Hop',
};

