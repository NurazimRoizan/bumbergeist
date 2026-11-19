import { ArrowDown, ArrowsClockwise, Crosshair, Play, Plus, Trophy } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { getSticker } from '../core';
import type { StickerType } from '../core';
import type { StepPicture as PictureName } from './tutorialScript';

const STICKER_PREFIX = 'sticker-';

const stickerOf = (picture: PictureName): StickerType | null =>
  picture.startsWith(STICKER_PREFIX) ? (picture.slice(STICKER_PREFIX.length) as StickerType) : null;

const ICONS: Readonly<Record<string, ReactNode>> = {
  belt: <ArrowsClockwise size={28} weight="bold" />,
  play: <Play size={28} weight="fill" />,
  lock: <Crosshair size={28} weight="bold" />,
  win: <Trophy size={28} weight="fill" />,
  plus: <Plus size={28} weight="bold" />,
  down: <ArrowDown size={28} weight="bold" />,
};

/**
 * The picture in a bubble, so a child who cannot read can still follow (tutorial requirement 2.4). A sticker shows its
 * own emoji (the owner's art replaces them later, D13); the rest are icons or a tiny drawing of the tile bar. `guide`
 * has no picture: the guide figure is the picture.
 */
export function StepPicture({ picture }: { picture: PictureName }) {
  if (picture === 'guide') return null;
  if (picture === 'territory') {
    return (
      <span className="coach__picture coach__picture--bar" aria-hidden="true">
        <i className="coach__bar coach__bar--player" />
        <i className="coach__bar coach__bar--enemy" />
      </span>
    );
  }
  const sticker = stickerOf(picture);
  return (
    <span className="coach__picture" aria-hidden="true">
      {sticker === null ? ICONS[picture] : getSticker(sticker).emoji}
    </span>
  );
}
