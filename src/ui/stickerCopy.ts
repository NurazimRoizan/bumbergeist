import { getSticker } from '../core';
import type { StickerType } from '../core';

/**
 * The names players see for the stickers (decision D72). `src/core` must not be edited, so the UI keeps the names it
 * shows here, the same way `levelCopy.ts` does for levels and `phone/shortTips.ts` for the one-line descriptions. Only
 * two names differ from the core's: "Frog Peek" showed a pair of eyes, not a frog, and "Far Scope" is now "Far Peek",
 * so Peek, Far Peek and Dizzy Peek read as one family. The core names stay for the engine and its tests.
 */
const NAME_OVERRIDES: Readonly<Partial<Record<StickerType, string>>> = {
  PEEK_HOP: 'Peek',
  PEEK_FAR: 'Far Peek',
};

/** The longest name a sticker card can show on one line at the narrowest card size. */
export const MAX_STICKER_NAME_LENGTH = 12;

/** The name to show (and to read to a screen reader) for a sticker type. */
export const stickerName = (type: StickerType): string => NAME_OVERRIDES[type] ?? getSticker(type).name;
