import { LockSimple } from '@phosphor-icons/react';
import { getSticker } from '../core';
import type { StickerType } from '../core';
import type { StickerAvailability } from '../campaign/availability';
import { consumeDragClick, startPress } from './drag/dragController';
import { categoryOf } from './stickerStyle';
import { useLongPress } from './useLongPress';
import { stickerName } from './stickerCopy';

interface StickerCardProps {
  type: StickerType;
  /** The belt is full: the card looks off and a tap explains why (it is not `disabled`, so it can still talk). */
  full: boolean;
  /**
   * Whether the sticker can be used here (D91). `locked` (found, not allowed in this level) shows dimmed with a lock;
   * `undiscovered` (not found yet) shows as a silhouette with a lock and no name. Neither adds nor drags; a tap explains.
   */
  availability?: StickerAvailability;
  onAdd: (type: StickerType) => void;
  /** Shows the description of a sticker (focus, long-press). */
  onPreview: (type: StickerType) => void;
  /** A tap on a card that cannot be used here. */
  onLocked?: (type: StickerType, availability: Exclude<StickerAvailability, 'usable'>) => void;
}

/** One Toybox sticker: a big, colored card. Tap adds it; press and hold shows what it does. */
export function StickerCard({ type, full, availability = 'usable', onAdd, onPreview, onLocked }: StickerCardProps) {
  const sticker = getSticker(type);
  const name = stickerName(sticker.type);
  const { handlers, consumed } = useLongPress(() => onPreview(type));

  if (availability !== 'usable') {
    const undiscovered = availability === 'undiscovered';
    return (
      <button
        type="button"
        className={`nb-button sticker-card sticker-card--${undiscovered ? 'undiscovered' : `${categoryOf(type)} sticker-card--locked`}`}
        aria-label={undiscovered ? 'Locked sticker, not found yet' : `${name}, locked in this level`}
        data-tour={`card-${type}`}
        aria-disabled="true"
        onClick={() => onLocked?.(type, availability)}
        onFocus={undiscovered ? undefined : () => onPreview(type)}
      >
        <span className="sticker-card__icon" aria-hidden="true">
          {sticker.emoji}
        </span>
        <span className="sticker-card__name" aria-hidden="true">
          {undiscovered ? '???' : name}
        </span>
        <span className="sticker-card__lock" aria-hidden="true">
          <LockSimple size={16} weight="bold" />
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`nb-button sticker-card sticker-card--${categoryOf(type)}`}
      aria-label={`Add ${name}`}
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
        {name}
      </span>
    </button>
  );
}
