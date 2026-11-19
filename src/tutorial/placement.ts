/**
 * Where the coach overlay draws things (tutorial requirement 6.1, design section 6). All pure, in plain pixel numbers,
 * so it is tested without a browser: the overlay reads the anchor's rectangle, the bubble's size, the viewport and the
 * safe-area insets, and these functions say where the spotlight and the bubble go.
 */

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** The distance the safe area keeps from each edge of the viewport (notches, rounded corners, gesture bars). */
export interface Insets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/** Room between the anchor and the bubble, and the smallest margin the bubble keeps from the edge of the safe area. */
export const BUBBLE_GAP = 12;

const right = (r: Rect): number => r.x + r.width;
const bottom = (r: Rect): number => r.y + r.height;

/** The part of the viewport the bubble may use: the viewport minus the insets. Never negative in size. */
export function safeRect(viewport: Size, insets: Insets): Rect {
  const x = Math.min(insets.left, viewport.width);
  const y = Math.min(insets.top, viewport.height);
  return {
    x,
    y,
    width: Math.max(0, viewport.width - insets.left - insets.right),
    height: Math.max(0, viewport.height - insets.top - insets.bottom),
  };
}

/** True when `rect` lies completely inside the safe area. */
export function insideSafeArea(rect: Rect, viewport: Size, insets: Insets): boolean {
  const safe = safeRect(viewport, insets);
  return rect.x >= safe.x && rect.y >= safe.y && right(rect) <= right(safe) && bottom(rect) <= bottom(safe);
}

/** True when the two rectangles share any area (touching edges do not count). */
export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < right(b) && b.x < right(a) && a.y < bottom(b) && b.y < bottom(a);
}

/**
 * The spotlight box: the anchor grown by `padding` on every side, then cut to the viewport so the dim layer never
 * has a hole that reaches past the screen.
 */
export function spotlightRect(anchor: Rect, padding: number, viewport: Size): Rect {
  const left = Math.max(0, anchor.x - padding);
  const top = Math.max(0, anchor.y - padding);
  const rightEdge = Math.min(viewport.width, right(anchor) + padding);
  const bottomEdge = Math.min(viewport.height, bottom(anchor) + padding);
  return { x: left, y: top, width: Math.max(0, rightEdge - left), height: Math.max(0, bottomEdge - top) };
}

export type BubbleSide = 'below' | 'above' | 'center';

export interface BubblePlacement {
  readonly x: number;
  readonly y: number;
  readonly side: BubbleSide;
  /**
   * True only for the `center` fallback when the bubble covers the anchor (an anchor too tall to leave room above or
   * below). The overlay then shrinks the bubble or drops its picture.
   */
  readonly coversAnchor: boolean;
}

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), Math.max(min, max));

/**
 * Where the bubble goes: below the anchor if there is room, else above, else centered in the safe area. Always
 * clamped to the safe area (a bubble bigger than it sits at its top-left corner), centered on the anchor sideways,
 * and never overlapping the anchor unless the `center` fallback has to. With no anchor it is centered.
 */
export function placeBubble(
  anchor: Rect | null,
  bubble: Size,
  viewport: Size,
  insets: Insets = NO_INSETS,
  options: { readonly gap?: number; readonly prefer?: 'below' | 'above' } = {},
): BubblePlacement {
  const gap = options.gap ?? BUBBLE_GAP;
  const safe = safeRect(viewport, insets);
  const centerX = clamp(safe.x + (safe.width - bubble.width) / 2, safe.x, right(safe) - bubble.width);
  const centered = (): BubblePlacement => {
    const y = clamp(safe.y + (safe.height - bubble.height) / 2, safe.y, bottom(safe) - bubble.height);
    const rect: Rect = { x: centerX, y, width: bubble.width, height: bubble.height };
    return { x: centerX, y, side: 'center', coversAnchor: anchor !== null && overlaps(rect, anchor) };
  };
  if (anchor === null) return centered();

  const x = clamp(anchor.x + (anchor.width - bubble.width) / 2, safe.x, right(safe) - bubble.width);

  const belowY = bottom(anchor) + gap;
  const below: BubblePlacement | null = belowY + bubble.height <= bottom(safe) ? { x, y: belowY, side: 'below', coversAnchor: false } : null;
  const aboveY = anchor.y - gap - bubble.height;
  const above: BubblePlacement | null = aboveY >= safe.y ? { x, y: aboveY, side: 'above', coversAnchor: false } : null;
  const [first, second] = options.prefer === 'above' ? [above, below] : [below, above];
  return first ?? second ?? centered();
}
