import type { Rect } from './drag/dragModel';

/** Pure popover placement. No DOM: the component measures rects and passes them in. */

export type PopoverSide = 'above' | 'below' | 'left' | 'right';

export interface Size {
  width: number;
  height: number;
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PlacementInput {
  /** The element the popover points at (the selected slot). */
  anchor: Rect;
  size: Size;
  viewport: Size;
  /** Safe-area insets. */
  insets: Insets;
  /**
   * Optional: the whole row the anchor sits in (the belt). Left/right placement goes beside this row instead of beside the anchor,
   * so the popover never covers the anchor's neighbours.
   */
  band?: Rect;
  /** Areas the popover must not cover (toybox, controls, the other slots). */
  keepClear: readonly Rect[];
  gap: number;
}

export interface Placement {
  x: number;
  y: number;
  side: PopoverSide;
  /** Distance from the popover's left (above/below) or top (left/right) edge to the anchor centre, for the little pointer. */
  arrowOffset: number;
}

const SIDE_ORDER: readonly PopoverSide[] = ['above', 'left', 'below', 'right'];
const ARROW_MARGIN = 16;

const intersects = (a: Rect, b: Rect): boolean =>
  a.left < b.left + b.width && a.left + a.width > b.left && a.top < b.top + b.height && a.top + a.height > b.top;

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), Math.max(min, max));

const clampArrow = (value: number, length: number): number => clamp(value, ARROW_MARGIN, length - ARROW_MARGIN);

/** Free space on a side of the anchor, inside the safe area. */
const freeSpace = (side: PopoverSide, input: PlacementInput): number => {
  const { viewport, insets, gap } = input;
  const anchor = input.anchor;
  const band = input.band ?? anchor;
  switch (side) {
    case 'above':
      return anchor.top - gap - insets.top;
    case 'below':
      return viewport.height - insets.bottom - (anchor.top + anchor.height + gap);
    case 'left':
      return band.left - gap - insets.left;
    case 'right':
      return viewport.width - insets.right - (band.left + band.width + gap);
  }
};

const place = (side: PopoverSide, input: PlacementInput): Placement => {
  const { anchor, size, viewport, insets, gap } = input;
  const band = input.band ?? anchor;
  const minX = insets.left;
  const maxX = viewport.width - insets.right - size.width;
  const minY = insets.top;
  const maxY = viewport.height - insets.bottom - size.height;
  const centerX = anchor.left + anchor.width / 2;
  const centerY = anchor.top + anchor.height / 2;

  if (side === 'above' || side === 'below') {
    const x = clamp(centerX - size.width / 2, minX, maxX);
    const y = side === 'above' ? anchor.top - gap - size.height : anchor.top + anchor.height + gap;
    return { x, y, side, arrowOffset: clampArrow(centerX - x, size.width) };
  }
  const y = clamp(centerY - size.height / 2, minY, maxY);
  const x = side === 'left' ? band.left - gap - size.width : band.left + band.width + gap;
  return { x, y, side, arrowOffset: clampArrow(centerY - y, size.height) };
};

const fits = (placement: Placement, input: PlacementInput): boolean => {
  const { size, viewport, insets, keepClear } = input;
  const rect: Rect = { left: placement.x, top: placement.y, width: size.width, height: size.height };
  const inside =
    rect.left >= insets.left &&
    rect.top >= insets.top &&
    rect.left + rect.width <= viewport.width - insets.right &&
    rect.top + rect.height <= viewport.height - insets.bottom;
  return inside && !keepClear.some((area) => intersects(rect, area));
};

/**
 * Picks the first side (above, left, below, right) where the popover is fully on screen and does
 * not cover a keep-clear area. If none works, uses the side with the most free space, clamped to the screen.
 */
export const placePopover = (input: PlacementInput): Placement => {
  for (const side of SIDE_ORDER) {
    const placement = place(side, input);
    if (fits(placement, input)) return placement;
  }
  const best = SIDE_ORDER.reduce((a, b) => (freeSpace(b, input) > freeSpace(a, input) ? b : a));
  const placement = place(best, input);
  const { size, viewport, insets } = input;
  return {
    ...placement,
    x: clamp(placement.x, insets.left, viewport.width - insets.right - size.width),
    y: clamp(placement.y, insets.top, viewport.height - insets.bottom - size.height),
  };
};

