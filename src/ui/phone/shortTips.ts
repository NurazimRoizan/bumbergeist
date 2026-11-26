import { STICKER_TYPES } from '../../core';
import type { StickerType } from '../../core';

/**
 * One-line sticker descriptions for the phone layout (decision D39). The core tooltips run to two
 * lines on a phone, and `src/core` must not be edited, so the UI keeps these shorter ones next to
 * the full text (the same way `stickerCopy.ts` overrides sticker names). The phone stylesheet shows
 * these; wider screens keep the core text. At most `MAX_SHORT_TIP_LENGTH` characters, so a line
 * fits a 360 px screen at 14 px with room to spare.
 */
export const MAX_SHORT_TIP_LENGTH = 34;

export const SHORT_TIPS: Readonly<Record<StickerType, string>> = {
  PEEK_HOP: 'Peeks 2 tiles, then 2 more!',
  PEEK_FAR: 'Peeks 5 tiles, then 5 more!',
  PEEK_SPIN: 'Checks the 4 tiles around you!',
  BONK_HAMMER: 'Bonks a spotted bad guy (3 tiles)!',
  CLONE_EGG: 'Hatches a baby copy of you!',
  SHELL_HIDE: 'Hides you in a shell!',
  BOOT_SLIDE: 'Walks 1 tile your way!',
  BOOT_CHASE: 'Hops 1 tile toward the bad guy!',
};

/** Every sticker type, for the test that checks the table is complete. */
export const SHORT_TIP_TYPES: readonly StickerType[] = STICKER_TYPES;
