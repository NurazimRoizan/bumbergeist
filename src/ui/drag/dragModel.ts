import type { StickerType } from '../../core';
import { moveToIndex } from '../../store/beltModel';

/** Pure drag-and-drop maths. No DOM, no React: the hook measures rects and feeds them in. */

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Movement (px) before a press becomes a drag. Below this it is a tap. */
export const DRAG_THRESHOLD_PX = 8;

/** How many slot sizes away from the nearest slot a drop still counts. */
const DROP_REACH_IN_SLOTS = 1.5;

export type DragSource = { kind: 'SLOT'; index: number } | { kind: 'STICKER'; type: StickerType };

export type DropResult =
  | { kind: 'MOVE'; from: number; to: number }
  | { kind: 'INSERT'; at: number; type: StickerType }
  | { kind: 'TRASH'; index: number }
  | { kind: 'NONE' };

export interface DropGeometry {
  /** Rects of the six slots in belt order. */
  slotRects: readonly Rect[];
  /** Number of filled slots (the belt length). */
  filled: number;
  /** The trash zone, or null when it is not shown. */
  trash: Rect | null;
}

export interface DropRules {
  canAdd: boolean;
  canRemove: boolean;
}

export const exceedsThreshold = (start: Point, now: Point): boolean =>
  Math.hypot(now.x - start.x, now.y - start.y) > DRAG_THRESHOLD_PX;

export const centerOf = (rect: Rect): Point => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });

export const containsPoint = (rect: Rect, point: Point): boolean =>
  point.x >= rect.left && point.x <= rect.left + rect.width && point.y >= rect.top && point.y <= rect.top + rect.height;

/** Index of the rect whose centre is closest to `point` (works for one row or a grid); -1 for no rects. */
export const nearestSlot = (point: Point, rects: readonly Rect[]): number => {
  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  rects.forEach((rect, i) => {
    const c = centerOf(rect);
    const d = Math.hypot(point.x - c.x, point.y - c.y);
    if (d < bestDistance) {
      best = i;
      bestDistance = d;
    }
  });
  return best;
};

/** Index of the nearest rect among `candidates`, or -1 when the point is too far from all of them. */
const nearestWithinReach = (point: Point, candidates: readonly Rect[]): number => {
  const i = nearestSlot(point, candidates);
  const rect = candidates[i];
  if (rect === undefined) return -1;
  const c = centerOf(rect);
  const reach = Math.max(rect.width, rect.height) * DROP_REACH_IN_SLOTS;
  return Math.hypot(point.x - c.x, point.y - c.y) <= reach ? i : -1;
};

/** Decides what a drop at `point` does. */
export const resolveDrop = (
  source: DragSource,
  point: Point,
  geometry: DropGeometry,
  rules: DropRules,
): DropResult => {
  const { slotRects, filled, trash } = geometry;

  if (source.kind === 'SLOT') {
    if (trash !== null && containsPoint(trash, point)) {
      return rules.canRemove ? { kind: 'TRASH', index: source.index } : { kind: 'NONE' };
    }
    const to = nearestWithinReach(point, slotRects.slice(0, filled));
    if (to === -1 || to === source.index) return { kind: 'NONE' };
    return { kind: 'MOVE', from: source.index, to };
  }

  if (!rules.canAdd) return { kind: 'NONE' };
  // Index `filled` is the first empty slot, meaning "append".
  const at = nearestWithinReach(point, slotRects.slice(0, Math.min(filled + 1, slotRects.length)));
  return at === -1 ? { kind: 'NONE' } : { kind: 'INSERT', at, type: source.type };
};

/** Fraction of a slot's size the pointer must be closer to a new target before the preview switches to it. */
export const HYSTERESIS_RATIO = 0.2;

const targetOf = (result: DropResult): number | null =>
  result.kind === 'MOVE' ? result.to : result.kind === 'INSERT' ? result.at : null;

/**
 * Like `resolveDrop`, but sticky: when the pointer is near the edge between two slots, the previous
 * target stays until the pointer is clearly closer to the new one. This stops the preview from
 * flickering back and forth. The drop itself uses this too, so it always matches what was shown.
 */
export const resolveDropSticky = (
  source: DragSource,
  point: Point,
  geometry: DropGeometry,
  rules: DropRules,
  previous: DropResult | null,
): DropResult => {
  const next = resolveDrop(source, point, geometry, rules);
  if (previous === null || previous.kind !== next.kind) return next;
  const a = targetOf(previous);
  const b = targetOf(next);
  if (a === null || b === null || a === b) return next;
  const rectA = geometry.slotRects[a];
  const rectB = geometry.slotRects[b];
  if (rectA === undefined || rectB === undefined) return next;
  const distanceA = Math.hypot(point.x - centerOf(rectA).x, point.y - centerOf(rectA).y);
  const distanceB = Math.hypot(point.x - centerOf(rectB).x, point.y - centerOf(rectB).y);
  return distanceB < distanceA - Math.max(rectA.width, rectA.height) * HYSTERESIS_RATIO ? next : previous;
};

/** What the belt looks like while a drag hovers somewhere. */
export interface Preview {
  /** `positions[i]` is the slot position where the sticker that sits at `i` is shown. */
  positions: readonly number[];
  /** Position of the dashed gap marker (where the dragged sticker would land), or null. */
  gap: number | null;
  /** The sticker being dragged out of the belt (it is drawn as the ghost), or null. */
  hidden: number | null;
}

/**
 * The belt as it would be if the drag were dropped now: stickers slide to make room for the dragged
 * one (or close the gap when it is dropped on the trash). It uses the same reorder and insert rules
 * as the real edit, so the preview and the result always agree.
 */
export const previewLayout = (source: DragSource, result: DropResult, filled: number): Preview => {
  const identity = Array.from({ length: filled }, (_, i) => i);

  if (source.kind === 'SLOT') {
    const s = source.index;
    if (result.kind === 'MOVE') {
      const positions = new Array<number>(filled).fill(0);
      moveToIndex(identity, result.from, result.to).forEach((item, position) => {
        positions[item] = position;
      });
      return { positions, gap: result.to, hidden: s };
    }
    if (result.kind === 'TRASH') {
      return { positions: identity.map((i) => (i > s ? i - 1 : i)), gap: null, hidden: s };
    }
    // Not over a valid target: everything stays, and the dragged sticker's home shows where it returns to.
    return { positions: identity, gap: s, hidden: s };
  }

  if (result.kind === 'INSERT') {
    return { positions: identity.map((i) => (i >= result.at ? i + 1 : i)), gap: result.at, hidden: null };
  }
  return { positions: identity, gap: null, hidden: null };
};
