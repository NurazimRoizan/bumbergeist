import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Trash } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { DIRECTIONS } from '../core';
import type { Direction } from '../core';
import { DIRECTION_WORD } from './directions';

const DIRECTION_ICON: Readonly<Record<Direction, ReactNode>> = {
  UP: <ArrowUp size={28} weight="bold" />,
  RIGHT: <ArrowRight size={28} weight="bold" />,
  DOWN: <ArrowDown size={28} weight="bold" />,
  LEFT: <ArrowLeft size={28} weight="bold" />,
};

interface SlotActionsProps {
  canMoveLeft: boolean;
  canMoveRight: boolean;
  canRemove: boolean;
  /** The selected sticker's direction, or null when it has none (the direction buttons are then hidden). */
  direction: Direction | null;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onRemove: () => void;
  onDirection: (direction: Direction) => void;
}

/**
 * Actions for the selected slot. Shown in place of the Toybox row. With direction
 * buttons present, Move and Remove shrink to icon-only squares so everything fits one row.
 */
export function SlotActions({
  canMoveLeft,
  canMoveRight,
  canRemove,
  direction,
  onMoveLeft,
  onMoveRight,
  onRemove,
  onDirection,
}: SlotActionsProps) {
  const compact = direction !== null;
  const buttonClass = `nb-button slot-actions__button${compact ? ' slot-actions__button--icon' : ''}`;
  return (
    <div className="slot-actions" role="group" aria-label="Selected sticker actions">
      <button type="button" className={buttonClass} aria-label="Move left" disabled={!canMoveLeft} onClick={onMoveLeft}>
        <span className="nb-button__icon" aria-hidden="true">
          <ArrowLeft size={28} weight="bold" />
        </span>
        {!compact && (
          <span className="nb-button__label" aria-hidden="true">
            Move left
          </span>
        )}
      </button>
      <button type="button" className={buttonClass} aria-label="Move right" disabled={!canMoveRight} onClick={onMoveRight}>
        <span className="nb-button__icon" aria-hidden="true">
          <ArrowRight size={28} weight="bold" />
        </span>
        {!compact && (
          <span className="nb-button__label" aria-hidden="true">
            Move right
          </span>
        )}
      </button>
      <button type="button" className={buttonClass} aria-label="Remove" disabled={!canRemove} onClick={onRemove}>
        <span className="nb-button__icon" aria-hidden="true">
          <Trash size={28} weight="bold" />
        </span>
        {!compact && (
          <span className="nb-button__label" aria-hidden="true">
            Remove
          </span>
        )}
      </button>
      {direction !== null && (
        <div className="slot-actions__directions" role="group" aria-label="Direction">
          {DIRECTIONS.map((d) => (
            <button
              key={d}
              type="button"
              className={`nb-button slot-actions__button slot-actions__button--icon slot-actions__dir${d === direction ? ' slot-actions__dir--on' : ''}`}
              aria-label={`Face ${DIRECTION_WORD[d]}`}
              aria-pressed={d === direction}
              onClick={() => onDirection(d)}
            >
              <span className="nb-button__icon" aria-hidden="true">
                {DIRECTION_ICON[d]}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
