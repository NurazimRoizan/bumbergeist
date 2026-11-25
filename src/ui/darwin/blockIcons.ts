import { ArrowCounterClockwise, Code, CopySimple, Crosshair, Eye, Hourglass, Question, Sword } from '@phosphor-icons/react';
import type { Icon } from '@phosphor-icons/react';
import type { BlockKind } from '../../core/darwin';

/** One icon per kind of block, for the cards and the shelf. */
export const BLOCK_ICONS: Readonly<Record<BlockKind, Icon>> = {
  look: Eye,
  if: Question,
  attack: Sword,
  copy: CopySimple,
  poke: Crosshair,
  wait: Hourglass,
  restart: ArrowCounterClockwise,
  raw: Code,
};
