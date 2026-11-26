import { ArrowLeft, ArrowRight, Check, Trash } from '@phosphor-icons/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { getSticker } from '../core';
import type { Direction, StickerType } from '../core';
import { DirectionPad } from './DirectionPad';
import { DIRECTION_VERB } from './directions';
import { placePopover } from './popoverPlacement';
import type { Insets, Placement } from './popoverPlacement';
import type { Rect } from './drag/dragModel';
import { categoryOf } from './stickerStyle';
import { stickerName } from './stickerCopy';
import { TriesRow } from './TriesRow';

interface SlotPopoverProps {
  type: StickerType;
  /** Zero-based slot the popover points at. */
  index: number;
  /** The belt list element; the popover finds the slot and the row from it. */
  beltElement: HTMLElement | null;
  /** Current direction for a directional sticker; null for the others (no D-pad). */
  direction: Direction | null;
  /** Tries of a peek sticker (its own or the default), or null for the others (no tries row). */
  tries: number | null;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  canRemove: boolean;
  /** Move focus into the popover on open (keyboard users). */
  takeFocus: boolean;
  onDirection: (direction: Direction) => void;
  onTries: (tries: number) => void;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onRemove: () => void;
  onDone: () => void;
}

const GAP_PX = 14;

const toRect = (r: DOMRect): Rect => ({ left: r.left, top: r.top, width: r.width, height: r.height });

/** Safe-area insets, read from the layout root's padding (which is set from `env(safe-area-inset-*)`). */
const readInsets = (): Insets => {
  const root = document.querySelector('.app-layout');
  if (root === null) return { top: 0, right: 0, bottom: 0, left: 0 };
  const style = getComputedStyle(root);
  const headerBottom = document.querySelector('.header')?.getBoundingClientRect().bottom ?? 0;
  return {
    top: Math.max(parseFloat(style.paddingTop) || 0, headerBottom + 8),
    right: parseFloat(style.paddingRight) || 0,
    bottom: parseFloat(style.paddingBottom) || 0,
    left: parseFloat(style.paddingLeft) || 0,
  };
};

/**
 * Floating options for the selected slot: a direction pad (directional stickers only), a tries row (peek
 * stickers only) and Move / Remove / Done. It floats over the page, so the dock never changes size, and it keeps
 * clear of the Toybox and the controls (anything marked `data-keep-clear`).
 */
export function SlotPopover({
  type,
  index,
  beltElement,
  direction,
  tries,
  canMoveLeft,
  canMoveRight,
  canRemove,
  takeFocus,
  onDirection,
  onTries,
  onMoveLeft,
  onMoveRight,
  onRemove,
  onDone,
}: SlotPopoverProps) {
  const sticker = getSticker(type);
  const directional = direction !== null;
  const hasTries = tries !== null;
  const ref = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [viewportTick, setViewportTick] = useState(0);

  useEffect(() => {
    const onResize = (): void => setViewportTick((n) => n + 1);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  // Measure after render and place. The popover is hidden until it has a position.
  useLayoutEffect(() => {
    const popover = ref.current;
    const slot = beltElement?.querySelector<HTMLElement>(`[data-slot-index="${index}"]`);
    if (popover === null || !beltElement || !slot) return;
    const keepClear = Array.from(document.querySelectorAll<HTMLElement>('[data-keep-clear]')).map((el) =>
      toRect(el.getBoundingClientRect()),
    );
    const next = placePopover({
      anchor: toRect(slot.getBoundingClientRect()),
      band: toRect(beltElement.getBoundingClientRect()),
      size: { width: popover.offsetWidth, height: popover.offsetHeight },
      viewport: { width: document.documentElement.clientWidth, height: window.innerHeight },
      insets: readInsets(),
      keepClear,
      gap: GAP_PX,
    });
    setPlacement((prev) =>
      prev !== null && prev.x === next.x && prev.y === next.y && prev.side === next.side && prev.arrowOffset === next.arrowOffset
        ? prev
        : next,
    );
  }, [beltElement, index, directional, hasTries, viewportTick]); // hasTries: the extra row changes the popover's height

  // Focus only once the popover is placed: while it measures it is hidden, and hidden things can't take focus.
  const placed = placement !== null;
  useEffect(() => {
    if (!takeFocus || !placed) return;
    const root = ref.current;
    const target =
      root?.querySelector<HTMLElement>('.dpad__button[aria-pressed="true"]') ??
      root?.querySelector<HTMLElement>('.icon-button:not([aria-disabled="true"])');
    target?.focus();
  }, [takeFocus, placed]);

  const style: CSSProperties & { '--arrow'?: string } =
    placement === null ? {} : { left: placement.x, top: placement.y, '--arrow': `${placement.arrowOffset}px` };

  return createPortal(
    <div
      ref={ref}
      className={`slot-popover slot-popover--${placement?.side ?? 'above'}${placement === null ? ' slot-popover--measuring' : ''}`}
      role="group"
      aria-label={`Options for ${stickerName(sticker.type)}`}
      style={style}
    >
      <p className="slot-popover__title">
        <span className="slot-popover__title-icon" aria-hidden="true">
          {sticker.emoji}
        </span>
        {direction === null ? stickerName(sticker.type) : `${stickerName(sticker.type)}: which way?`}
      </p>
      {direction !== null && (
        <DirectionPad
          value={direction}
          onChange={onDirection}
          label={`Which way should ${stickerName(sticker.type)} go?`}
          verb={DIRECTION_VERB[type] ?? 'Face'}
          center={sticker.emoji}
          category={categoryOf(type)}
          tour="direction"
        />
      )}
      {tries !== null && <TriesRow tries={tries} name={stickerName(sticker.type)} onChange={onTries} />}
      <div className="slot-popover__actions" role="group" aria-label="Sticker actions">
        <button
          type="button"
          className="nb-button icon-button"
          aria-label="Move left"
          title="Move left"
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
          title="Move right"
          aria-disabled={!canMoveRight}
          onClick={() => {
            if (canMoveRight) onMoveRight();
          }}
        >
          <ArrowRight size={28} weight="bold" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="nb-button icon-button"
          aria-label="Remove"
          title="Remove"
          aria-disabled={!canRemove}
          onClick={onRemove}
        >
          <Trash size={28} weight="bold" aria-hidden="true" />
        </button>
        <button type="button" className="nb-button icon-button icon-button--done" aria-label="Done" title="Done" onClick={onDone}>
          <Check size={28} weight="bold" aria-hidden="true" />
        </button>
      </div>
      <span className="slot-popover__arrow" aria-hidden="true" />
    </div>,
    document.body,
  );
}



