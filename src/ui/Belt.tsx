import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { getSticker } from '../core';
import type { SpeciesId } from '../core';
import { buildSlots, critterSizeText, parseBeltKey } from '../store/beltModel';
import {
  selectBeltKeyOf,
  selectBeltLengthOf,
  selectNextSlotOf,
  selectPatienceOf,
  selectSearchMissesOf,
} from '../store/selectors';
import { useGameStore } from '../store/useGameStore';
import { DIRECTION_ARROW, DIRECTION_WORD } from './directions';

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
  /** Selects the slot, or clears the selection when it is already selected. */
  onSelect: (index: number) => void;
  /** Disables the slots while a restart confirmation is open. */
  locked: boolean;
  /** Show the "Critter Size" text (the species switch shows it in Custom Sandbox instead). */
  showSize: boolean;
  /** Extra content at the end of the row, e.g. the species switch. */
  trailing?: ReactNode;
}

/** A species' Sticker Belt: 6 slots in run order. Tapping a filled slot selects it. */
export function Belt({ species, selectedIndex, onSelect, locked, showSize, trailing }: BeltProps) {
  const selectors = SELECTORS[species];
  const beltKey = useGameStore(selectors.key);
  const length = useGameStore(selectors.length);
  const nextSlot = useGameStore(selectors.next);
  const misses = useGameStore(selectors.misses);
  const patience = useGameStore(selectors.patience);
  const slots = useMemo(() => buildSlots(parseBeltKey(beltKey)), [beltKey]);

  return (
    <div className="belt-row">
      <ol className="belt" aria-label="Sticker belt">
        {slots.map((slot, i) => {
          const isNext = i === nextSlot;
          if (slot.type === null) {
            return (
              <li key={slot.position} className="belt__item">
                <span className="slot slot--empty" aria-label={`Slot ${slot.position}: empty`}>
                  <span className="slot__number" aria-hidden="true">
                    {slot.position}
                  </span>
                </span>
              </li>
            );
          }
          const sticker = getSticker(slot.type);
          const isSelected = i === selectedIndex;
          // Searching: the belt is parked on this Peek because the last one missed.
          const isSearching = isNext && misses > 0;
          return (
            <li key={slot.position} className="belt__item">
              <button
                type="button"
                className={`nb-button slot${isNext ? ' slot--next' : ''}${isSearching ? ' slot--searching' : ''}${isSelected ? ' slot--selected' : ''}`}
                aria-label={`Slot ${slot.position}: ${sticker.name}${slot.direction === null ? '' : `, facing ${DIRECTION_WORD[slot.direction]}`}.${isSelected ? ' Selected.' : ' Select to move or remove.'}${isNext ? ' Runs next.' : ''}${isSearching ? ` Searching: ${misses} of ${patience} misses so far.` : ''}`}
                aria-pressed={isSelected}
                disabled={locked}
                onClick={() => onSelect(i)}
              >
                <span className="slot__number" aria-hidden="true">
                  {slot.position}
                </span>
                <span className="slot__icon" aria-hidden="true">
                  {sticker.emoji}
                </span>
                {slot.direction !== null && (
                  <span className="slot__arrow" aria-hidden="true">
                    {DIRECTION_ARROW[slot.direction]}
                  </span>
                )}
                {isNext && (
                  <span className="slot__next" aria-hidden="true">
                    ▼
                  </span>
                )}
                {isSearching && !isSelected && (
                  <span className="slot__search" aria-hidden="true">
                    {'\u{1F50E}'}
                    {misses}/{patience}
                  </span>
                )}
                {isSelected && (
                  <span className="slot__check" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
      {showSize && <span className="critter-size">{critterSizeText(length)}</span>}
      {trailing}
    </div>
  );
}
