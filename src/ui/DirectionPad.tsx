import { useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { DIRECTIONS } from '../core';
import type { Direction } from '../core';
import { DirectionIcon } from './DirectionIcon';
import { DIRECTION_WORD } from './directions';
import type { StickerCategory } from './stickerStyle';

interface DirectionPadProps {
  /** The chosen direction, or null when none is chosen yet. */
  value: Direction | null;
  onChange: (direction: Direction) => void;
  /** Called when the already chosen direction is tapped again (nothing changes). */
  onSame?: () => void;
  /** Accessible name of the group, e.g. "Which way should Peek look?". */
  label: string;
  /** What the buttons announce, e.g. "Look" gives "Look up". */
  verb?: string;
  /** Shown in the middle of the cross (usually the sticker emoji). */
  center?: ReactNode;
  category?: StickerCategory;
  /** 'cross' is the 3×3 plus shape; 'row' is a compact line of four buttons (left, up, down, right). */
  layout?: 'cross' | 'row';
  disabled?: boolean;
  /** The `data-tour` name the tutorial can spotlight (no behavior). */
  tour?: string;
}

const KEY_TO_DIRECTION: Readonly<Record<string, Direction>> = {
  ArrowUp: 'UP',
  ArrowRight: 'RIGHT',
  ArrowDown: 'DOWN',
  ArrowLeft: 'LEFT',
};

/**
 * Four big arrow buttons laid out as a cross; one tap picks a direction. Arrow keys move the
 * focus between the buttons (one tab stop for the whole pad), Enter or Space picks.
 */
export function DirectionPad({
  value,
  onChange,
  onSame,
  label,
  verb = 'Face',
  center,
  category,
  layout = 'cross',
  disabled = false,
  tour,
}: DirectionPadProps) {
  const groupRef = useRef<HTMLDivElement>(null);
  const tabStop: Direction = value ?? 'UP';

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const target = KEY_TO_DIRECTION[event.key];
    if (target === undefined) return;
    event.preventDefault();
    groupRef.current?.querySelector<HTMLButtonElement>(`[data-dir="${target}"]`)?.focus();
  };

  return (
    // The arrow keys are a keyboard shortcut over real buttons, which stay individually reachable.
    <div
      ref={groupRef}
      className={`dpad${layout === 'row' ? ' dpad--row' : ''}${category === undefined ? '' : ` dpad--${category}`}`}
      role="group"
      aria-label={label}
      data-tour={tour}
      onKeyDown={onKeyDown}
    >
      {DIRECTIONS.map((direction) => (
        <button
          key={direction}
          type="button"
          className="nb-button dpad__button"
          data-dir={direction}
          aria-label={`${verb} ${DIRECTION_WORD[direction]}`}
          aria-pressed={value === direction}
          tabIndex={direction === tabStop ? 0 : -1}
          disabled={disabled}
          onClick={() => {
            if (value !== direction) onChange(direction);
            else onSame?.();
          }}
        >
          <DirectionIcon direction={direction} size={30} />
        </button>
      ))}
      {center !== undefined && (
        <span className="dpad__center" aria-hidden="true">
          {center}
        </span>
      )}
    </div>
  );
}

