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
 *
 * `avoid` lists other spotlighted rectangles (the board next to the spotted chip): the bubble then goes beside
 * whichever of them leaves room without covering any of them, and falls back to the rule above when none does.
 */
export function placeBubble(
  anchor: Rect | null,
  bubble: Size,
  viewport: Size,
  insets: Insets = NO_INSETS,
  options: { readonly gap?: number; readonly prefer?: 'below' | 'above'; readonly avoid?: readonly Rect[] } = {},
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

  /** Below and above `ref`, in the preferred order, where they fit in the safe area. */
  const besides = (ref: Rect): BubblePlacement[] => {
    const x = clamp(ref.x + (ref.width - bubble.width) / 2, safe.x, right(safe) - bubble.width);
    const belowY = bottom(ref) + gap;
    const aboveY = ref.y - gap - bubble.height;
    const below: BubblePlacement | null = belowY + bubble.height <= bottom(safe) ? { x, y: belowY, side: 'below', coversAnchor: false } : null;
    const above: BubblePlacement | null = aboveY >= safe.y ? { x, y: aboveY, side: 'above', coversAnchor: false } : null;
    const ordered = options.prefer === 'above' ? [above, below] : [below, above];
    return ordered.filter((p): p is BubblePlacement => p !== null);
  };

  const avoid = options.avoid ?? [];
  if (avoid.length > 0) {
    const spots = [anchor, ...avoid];
    const boxAt = (p: BubblePlacement): Rect => ({ x: p.x, y: p.y, width: bubble.width, height: bubble.height });
    const clear = (p: BubblePlacement): boolean => spots.every((s) => !overlaps(boxAt(p), s));
    /** Right of and left of `ref`, top-aligned with it, where they fit. */
    const sides = (ref: Rect): BubblePlacement[] => {
      const y = clamp(ref.y, safe.y, bottom(safe) - bubble.height);
      const rightX = right(ref) + gap;
      const leftX = ref.x - gap - bubble.width;
      const out: BubblePlacement[] = [];
      if (rightX + bubble.width <= right(safe)) out.push({ x: rightX, y, side: 'below', coversAnchor: false });
      if (leftX >= safe.x) out.push({ x: leftX, y, side: 'below', coversAnchor: false });
      return out;
    };
    const tidy = [...spots.flatMap(besides), ...spots.flatMap(sides)];
    const found = tidy.find(clear);
    if (found !== undefined) return found;
    // Nothing is clear: the place that covers least of the other spotlights, never the anchor itself. The bubble is
    // pinned to the top or bottom of the safe area too, which is where a phone has room under or over the board.
    const pinned = (['top', 'bottom'] as const).map((edge): BubblePlacement => {
      const y = edge === 'top' ? safe.y : bottom(safe) - bubble.height;
      const x = clamp(anchor.x + (anchor.width - bubble.width) / 2, safe.x, right(safe) - bubble.width);
      return { x, y, side: edge === 'top' ? 'above' : 'below', coversAnchor: false };
    });
    const area = (p: BubblePlacement): number =>
      avoid.reduce((sum, s) => {
        const b = boxAt(p);
        const w = Math.min(right(b), right(s)) - Math.max(b.x, s.x);
        const h = Math.min(bottom(b), bottom(s)) - Math.max(b.y, s.y);
        return sum + (w > 0 && h > 0 ? w * h : 0);
      }, 0);
    const fallback = [...tidy, ...pinned].filter((p) => !overlaps(boxAt(p), anchor)).sort((a, b) => area(a) - area(b))[0];
    if (fallback !== undefined) return fallback;
  }
  return besides(anchor)[0] ?? centered();
}
