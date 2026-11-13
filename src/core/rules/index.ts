import { executeBonk } from './bonk';
import { executeChase } from './chase';
import { executeClone } from './clone';
import { executePeekFar, executePeekHop, executePeekSpin } from './peek';
import { executeShell } from './shell';
import { executeSlide } from './slide';
import type { RuleTable } from './types';

/** Dispatch table of sticker rules; TypeScript enforces an entry for every StickerType. */
export const RULES: RuleTable = {
  PEEK_HOP: executePeekHop,
  PEEK_FAR: executePeekFar,
  PEEK_SPIN: executePeekSpin,
  BONK_HAMMER: executeBonk,
  CLONE_EGG: executeClone,
  SHELL_HIDE: executeShell,
  BOOT_SLIDE: executeSlide,
  BOOT_CHASE: executeChase,
};
