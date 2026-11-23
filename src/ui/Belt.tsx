import { LockSimple, Plus, X } from '@phosphor-icons/react';
import { useMemo } from 'react';
import type { CSSProperties, Ref } from 'react';
import type { SpeciesId } from '../core';
import { SLOT_COUNT, buildSlots, critterSizeText, parseBeltKey } from '../store/beltModel';
import {
  selectBeltKeyOf,
  selectBeltLengthOf,
  selectNextSlotOf,
  selectPatienceOf,
  selectSearchMissesOf,
} from '../store/selectors';
import { useGameStore } from '../store/useGameStore';
import { useDragStore } from './drag/dragStore';
import { useDragPreview } from './drag/useDragPreview';
import { Slot } from './Slot';

const SELECTORS = {
  PLAYER: {
    key: selectBeltKeyOf('PLAYER'),
    length: selectBeltLengthOf('PLAYER'),
    next: selectNextSlotOf('PLAYER'),
    misses: selectSearchMissesOf('PLAYER'),
    patience: selectPatienceOf('PLAYER'),
  },
  ENEMY: {
    key: selectBeltKeyOf('ENEMY'),
    length: selectBeltLengthOf('ENEMY'),
    next: selectNextSlotOf('ENEMY'),
    misses: selectSearchMissesOf('ENEMY'),
    patience: selectPatienceOf('ENEMY'),
  },
} as const;

interface BeltProps {
  species: SpeciesId;
  /** Index of the selected slot, or null. */
  selectedIndex: number | null;
  /** The slot that wobbles now, or null. */
  wobbleSlot: number | null;
  wobbleToken: number;
  /** Selects the slot, or clears the selection when it is already selected. */
  onSelect: (index: number, viaKeyboard: boolean) => void;
  /** Shows a slot's sticker description (long-press). */
  onPreviewSlot: (index: number) => void;
  /** Show the "Critter Size" text (the sandbox shows it in the species tabs instead). */
  showSize: boolean;
  /** The list element, for anchoring the popover. */
  listRef?: Ref<HTMLOListElement>;
  /** Phone layout only: shows a remove badge on the selected slot (decision D38). Omitted elsewhere. */
  onRemoveSelected?: () => void;
  /** False when the belt is at its minimum, so the badge looks unavailable (it still explains why). */
  canRemove?: boolean;
  /** Phone layout only: empty slots become buttons showing a plus that open the sticker picker (decision D41). */
  onOpenPicker?: (viaKeyboard: boolean) => void;
  /** The first empty slot pulses to say where to start (until the picker has been opened once). */
  pulseEmpty?: boolean;
}

/** A species' Sticker Belt: 6 slots in run order. Tapping a filled slot selects it. */
export function Belt({
  species,
  selectedIndex,
  wobbleSlot,
  wobbleToken,
  onSelect,
  onPreviewSlot,
  showSize,
  listRef,
  onRemoveSelected,
  canRemove = true,
  onOpenPicker,
  pulseEmpty = false,
}: BeltProps) {
  const selectors = SELECTORS[species];
  const beltKey = useGameStore(selectors.key);
  const length = useGameStore(selectors.length);
  const nextSlot = useGameStore(selectors.next);
  const misses = useGameStore(selectors.misses);
  const patience = useGameStore(selectors.patience);
  // A daily puzzle limits the belt (D98): the slots past the limit show locked.
  const beltLimit = useGameStore((s) => (species === 'PLAYER' ? (s.beltLimit ?? SLOT_COUNT) : SLOT_COUNT));
  const slots = useMemo(() => buildSlots(parseBeltKey(beltKey), beltLimit), [beltKey, beltLimit]);
  // While dragging, the stickers slide to show the belt as it would be if dropped now.
  const preview = useDragPreview();
  const dragRects = useDragStore((s) => s.slotRects);

  const firstEmpty = slots.findIndex((slot) => slot.type === null && !slot.locked);

  /** Class and slide offset for the slot at i while a drag is previewing. */
  const itemProps = (i: number): { className: string; style?: CSSProperties } => {
    const base = 'belt__item';
    if (preview === null) return { className: base };
    const target = preview.positions[i];
    const from = dragRects[i];
    const to = target === undefined ? undefined : dragRects[target];
    const hidden = preview.hidden === i ? ' belt__item--lifted' : '';
    if (target === undefined || target === i || from === undefined || to === undefined) {
      return { className: base + hidden };
    }
    return {
      className: base + ' belt__item--moved' + hidden,
      style: { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px)` },
    };
  };

  return (
    <div className="belt-row" data-trash-above={onOpenPicker === undefined ? undefined : ''}>
      <ol className={`belt${preview === null ? '' : ' belt--previewing'}`} aria-label="Sticker belt" ref={listRef} data-tour="belt">
        {slots.map((slot, i) =>
          slot.locked ? (
            <li key={slot.position} {...itemProps(i)}>
              <span className="nb-button slot slot--empty slot--locked" role="img" aria-label={`Slot ${slot.position}: locked, not in today's puzzle`} data-tour={`slot-${slot.position}`}>
                <LockSimple size={22} weight="bold" aria-hidden="true" />
              </span>
            </li>
          ) : slot.type === null ? (
            <li key={slot.position} {...itemProps(i)}>
              {onOpenPicker === undefined ? (
                <span className="nb-button slot slot--empty" role="img" aria-label={`Slot ${slot.position}: empty`} data-tour={`slot-${slot.position}`}>
                  <span className="slot__number" aria-hidden="true">
                    {slot.position}
                  </span>
                </span>
              ) : (
                <button
                  type="button"
                  className={`nb-button slot slot--empty slot--empty-button${pulseEmpty && i === firstEmpty ? ' slot--empty-pulse' : ''}`}
                  aria-label={`Slot ${slot.position}: empty. Tap to add a sticker.`}
                  data-tour={`slot-${slot.position}`}
                  onClick={(event) => onOpenPicker(event.detail === 0)}
                >
                  <Plus size={22} weight="bold" aria-hidden="true" />
                </button>
              )}
            </li>
          ) : (
            <li key={slot.position} {...itemProps(i)}>
              <Slot
                slot={slot}
                displayNumber={preview?.positions[i] === undefined ? undefined : preview.positions[i] + 1}
                index={i}
                isNext={i === nextSlot}
                isSelected={i === selectedIndex}
                misses={misses}
                patience={patience}
                wobbleToken={wobbleToken}
                wobbling={i === wobbleSlot && i === selectedIndex}
                onSelect={onSelect}
                onPreview={onPreviewSlot}
              />
              {onRemoveSelected !== undefined && i === selectedIndex && (
                <button
                  type="button"
                  className={`slot-remove${canRemove ? '' : ' slot-remove--disabled'}`}
                  aria-label={`Remove slot ${slot.position}`}
                  aria-disabled={!canRemove}
                  onClick={onRemoveSelected}
                >
                  <span className="slot-remove__dot" aria-hidden="true">
                    <X size={14} weight="bold" />
                  </span>
                </button>
              )}
            </li>
          ),
        )}
      </ol>
      {showSize && <span className="critter-size">{critterSizeText(length)}</span>}
    </div>
  );
}






