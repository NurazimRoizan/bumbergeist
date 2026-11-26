import { useState } from 'react';
import { getSticker } from '../core';
import type { SlotModel } from '../store/beltModel';
import { DirectionIcon } from './DirectionIcon';
import { consumeDragClick, startPress } from './drag/dragController';
import { DIRECTION_WORD } from './directions';
import { categoryOf } from './stickerStyle';
import { useLongPress } from './useLongPress';
import { stickerName } from './stickerCopy';

interface SlotProps {
  slot: SlotModel;
  /** The run-order number to show; differs from the slot's own while a drag previews a new order. */
  displayNumber?: number;
  /** Zero-based position on the belt. */
  index: number;
  /** The belt runs this slot next. */
  isNext: boolean;
  isSelected: boolean;
  /** The belt is parked on this Peek because the last one missed. */
  misses: number;
  /** The Critter's default tries; a slot with its own (`slot.patience`) uses that instead. */
  patience: number;
  /** Bumped on every select, so the wobble animation restarts. */
  wobbleToken: number;
  /** This slot should wobble now (it was just tapped or just added). */
  wobbling: boolean;
  /** True for Enter/Space (a click with no pointer), so the popover can take keyboard focus. */
  onSelect: (index: number, viaKeyboard: boolean) => void;
  /** Shows the description of this sticker (long-press). */
  onPreview: (index: number) => void;
}

/** A filled belt slot: a colored sticker with its number and, for directional ones, a big arrow. */
export function Slot({ slot, displayNumber, index, isNext, isSelected, misses, patience, wobbleToken, wobbling, onSelect, onPreview }: SlotProps) {
  const { handlers, consumed } = useLongPress(() => onPreview(index));
  // The direction badge pops only when THIS sticker's direction changes. A different sticker landing in
  // the slot (after a reorder, a removal or an add) is not a change and must not pop.
  const [shown, setShown] = useState({ type: slot.type, direction: slot.direction, pop: false });
  if (shown.type !== slot.type || shown.direction !== slot.direction) {
    setShown({ type: slot.type, direction: slot.direction, pop: shown.type === slot.type });
  }
  if (slot.type === null) return null;

  const sticker = getSticker(slot.type);
  const isSearching = isNext && misses > 0;
  // A peek with its own tries shows those; everything else shows the Critter's default.
  const tries = slot.patience ?? patience;
  const classes = [
    'nb-button',
    'slot',
    `slot--${categoryOf(slot.type)}`,
    isNext ? 'slot--next' : '',
    isSearching ? 'slot--searching' : '',
    isSelected ? 'slot--selected' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const label =
    `Slot ${slot.position}: ${stickerName(sticker.type)}` +
    (slot.direction === null ? '' : `, facing ${DIRECTION_WORD[slot.direction]}`) +
    `.${isSelected ? ' Selected.' : ' Tap to change it.'}` +
    (isNext ? ' Runs next.' : '') +
    (isSearching ? ` Searching: ${misses} of ${tries} tries so far.` : '');

  return (
    <button
      type="button"
      className={classes}
      data-slot-index={index}
      data-tour={`slot-${index + 1}`}
      aria-label={label}
      aria-pressed={isSelected}
      onClick={(event) => {
        if (consumeDragClick() || consumed()) return; // the end of a drag, or a long-press that only showed the description
        onSelect(index, event.detail === 0);
      }}
      {...handlers}
      onPointerDown={(event) => {
        handlers.onPointerDown(event);
        if (slot.type !== null) startPress(event, { kind: 'SLOT', index }, { emoji: sticker.emoji, category: categoryOf(slot.type) });
      }}
    >
      {/* Keyed by the wobble token: a re-select remounts the body and replays the animation. */}
      <span
        key={wobbling ? wobbleToken : 'still'}
        className={`slot__body${wobbling ? ' slot__body--wobble' : ''}`}
        aria-hidden="true"
      >
        <span className="slot__number">{displayNumber ?? slot.position}</span>
        <span className="slot__icon">{sticker.emoji}</span>
        {slot.direction !== null && (
          <span
            key={slot.direction}
            className={`slot__arrow${shown.pop ? ' slot__arrow--pop' : ''}`}
            onAnimationEnd={() => setShown((s) => (s.pop ? { ...s, pop: false } : s))}
          >
            <DirectionIcon direction={slot.direction} size={16} />
          </span>
        )}
        {isSearching && !isSelected && (
          <span className="slot__search">
            {'\u{1F50E}'}
            {misses}/{tries}
          </span>
        )}
      </span>
      {isNext && (
        <span className="slot__next" aria-hidden="true">
          ▼
        </span>
      )}
      {isSelected && (
        <>
          <span className="slot__check" aria-hidden="true">
            ✓
          </span>
          {/* Grip dots: this one can be dragged. */}
          <span className="slot__grip" aria-hidden="true" />
        </>
      )}
    </button>
  );
}







