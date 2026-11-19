import { getSticker } from '../core';
import type { StickerType } from '../core';
import { consumeDragClick, startPress } from './drag/dragController';
import { categoryOf } from './stickerStyle';
import { useLongPress } from './useLongPress';
import { stickerName } from './stickerCopy';

interface StickerCardProps {
  type: StickerType;
  /** The belt is full: the card looks off and a tap explains why (it is not `disabled`, so it can still talk). */
  full: boolean;
  onAdd: (type: StickerType) => void;
  /** Shows the description of a sticker (focus, long-press). */
  onPreview: (type: StickerType) => void;
}

/** One Toybox sticker: a big, colored card. Tap adds it; press and hold shows what it does. */
export function StickerCard({ type, full, onAdd, onPreview }: StickerCardProps) {
  const sticker = getSticker(type);
  const { handlers, consumed } = useLongPress(() => onPreview(type));
  return (
    <button
      type="button"
      className={`nb-button sticker-card sticker-card--${categoryOf(type)}`}
      aria-label={`Add ${stickerName(sticker.type)}`}
      data-tour={`card-${type}`}
      aria-disabled={full}
      onClick={() => {
        if (consumeDragClick() || consumed()) return; // the end of a drag, or a long-press that only showed the description
        onAdd(type);
      }}
      onFocus={() => onPreview(type)}
      {...handlers}
      onPointerDown={(event) => {
        handlers.onPointerDown(event);
        startPress(event, { kind: 'STICKER', type }, { emoji: sticker.emoji, category: categoryOf(type) });
      }}
    >
      <span className="sticker-card__icon" aria-hidden="true">
        {sticker.emoji}
      </span>
      <span className="sticker-card__name" aria-hidden="true">
        {stickerName(sticker.type)}
      </span>
    </button>
  );
}

