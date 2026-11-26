import { ArrowLeft, ArrowRight } from '@phosphor-icons/react';
import { useEffect, useRef } from 'react';
import { getSticker } from '../core';
import type { Direction, StickerType } from '../core';
import { DirectionPad } from './DirectionPad';
import { DIRECTION_VERB } from './directions';
import { categoryOf } from './stickerStyle';
import { stickerName } from './stickerCopy';
import { TriesRow } from './TriesRow';

interface SlotEditorProps {
  type: StickerType;
  /** The current direction of the selected sticker; null for one without a direction (Dizzy Peek). */
  direction: Direction | null;
  /** Tries of a peek sticker (its own or the default), or null for the others (no tries row). */
  tries: number | null;
  /** Move focus into the editor on open (keyboard users). */
  takeFocus: boolean;
  /** Picks a direction; the caller closes the editor afterwards. */
  onDirection: (direction: Direction) => void;
  /** Sets the tries; the editor stays open. */
  onTries: (tries: number) => void;
  /** The chosen direction was tapped again: nothing changes, so only close. */
  onSame: () => void;
}

/**
 * The phone layout's slot editor (decisions D38 and D41). It fills the picker panel in place of the sticker
 * cards while a directional sticker's slot (or a peek's) has been tapped. It holds the direction cross (the panel's
 * header says "which way?"; one tap picks a way and the caller closes it) and, for a peek, the tries row (which
 * leaves the editor open). Remove is the badge on the slot and Move is dragging (with hidden buttons for screen readers),
 * so there is no Done button. The popover (`SlotPopover`) stays for wider screens.
 */
export function SlotEditor({ type, direction, tries, takeFocus, onDirection, onTries, onSame }: SlotEditorProps) {
  const sticker = getSticker(type);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!takeFocus) return;
    const root = ref.current;
    (root?.querySelector<HTMLElement>('.dpad__button[aria-pressed="true"]') ?? root?.querySelector<HTMLElement>('.icon-button'))?.focus();
  }, [takeFocus]);

  return (
    <div ref={ref} className="slot-editor" role="group" aria-label={`Options for ${stickerName(sticker.type)}`}>
      {direction !== null && (
        <DirectionPad
          value={direction}
          onChange={onDirection}
          onSame={onSame}
          label={`Which way should ${stickerName(sticker.type)} go?`}
          verb={DIRECTION_VERB[type] ?? 'Face'}
          center={sticker.emoji}
          category={categoryOf(type)}
          tour="direction"
        />
      )}
      {tries !== null && <TriesRow tries={tries} name={stickerName(sticker.type)} onChange={onTries} />}
    </div>
  );
}

interface SlotMovesProps {
  canMoveLeft: boolean;
  canMoveRight: boolean;
  onMoveLeft: () => void;
  onMoveRight: () => void;
}

/**
 * Move left and Move right for the selected slot on the phone layout. Sighted players drag instead, so
 * these are visually hidden; screen readers and keyboards still reach them (dragging needs a one-tap
 * alternative, WCAG 2.2 criterion 2.5.7). They appear while one of them has keyboard focus (decision D38).
 */
export function SlotMoves({ canMoveLeft, canMoveRight, onMoveLeft, onMoveRight }: SlotMovesProps) {
  return (
    <div className="slot-moves" role="group" aria-label="Move the selected sticker">
      <button
        type="button"
        className="nb-button icon-button"
        aria-label="Move left"
        aria-disabled={!canMoveLeft}
        onClick={() => {
          if (canMoveLeft) onMoveLeft();
        }}
      >
        <ArrowLeft size={28} weight="bold" aria-hidden="true" />
      </button>
      <button
        type="button"
        className="nb-button icon-button"
        aria-label="Move right"
        aria-disabled={!canMoveRight}
        onClick={() => {
          if (canMoveRight) onMoveRight();
        }}
      >
        <ArrowRight size={28} weight="bold" aria-hidden="true" />
      </button>
    </div>
  );
}