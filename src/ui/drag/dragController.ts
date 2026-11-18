import type { PointerEvent as ReactPointerEvent } from 'react';
import type { StickerType } from '../../core';
import type { StickerCategory } from '../stickerStyle';
import { containsPoint, exceedsThreshold, resolveDropSticky } from './dragModel';
import type { DragSource, DropGeometry, DropResult, DropRules, Point, Rect } from './dragModel';
import { useDragStore } from './dragStore';

/**
 * The DOM side of drag and drop (the maths is in `dragModel.ts`). A press on a slot or a Toybox
 * card calls `startPress`. If the pointer then moves past the threshold it becomes a drag: a
 * ghost follows the pointer (moved through a ref, never through React state) and on release the
 * drop is resolved and handed to the handlers the Dock registered. A press that never moves is
 * left alone, so the normal click (tap) still runs.
 */

export type BlockedReason = 'FULL' | 'MIN';

export interface DropHandlers {
  /** Current belt rules, read when a drag starts. */
  rules: () => DropRules & { filled: number };
  onMove: (from: number, to: number) => void;
  onInsert: (at: number, type: StickerType) => void;
  onTrash: (index: number) => void;
  /** A drop that was refused because the belt is full or at its minimum. */
  onBlocked: (reason: BlockedReason) => void;
}

export interface GhostVisual {
  emoji: string;
  category: StickerCategory;
}

interface Session {
  source: DragSource;
  visual: GhostVisual;
  pointerId: number;
  start: Point;
  started: boolean;
  origin: Rect;
  geometry: DropGeometry | null;
  rules: DropRules;
  /** The drop the preview is showing; also the sticky reference for the next move. */
  result: DropResult;
}

const RETURN_MS = 160;
/** Height of the phone layout's trash band above the belt strip. */
const TRASH_BAND_PX = 48;
/** Clicks right after a drag ends are the drag's own mouse-up, not a tap. */
const CLICK_GUARD_MS = 120;

let handlers: DropHandlers | null = null;
let session: Session | null = null;
let ghostElement: HTMLElement | null = null;
let lastPoint: Point = { x: 0, y: 0 };
let clickGuardUntil = 0;

export const registerDropHandlers = (next: DropHandlers | null): void => {
  handlers = next;
};

/** True just after a drag ended; click handlers on draggable items return early when it is. */
export const consumeDragClick = (): boolean => performance.now() < clickGuardUntil;

const toRect = (r: DOMRect): Rect => ({ left: r.left, top: r.top, width: r.width, height: r.height });

const prefersReducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const positionGhost = (point: Point, scale = 1.08): void => {
  const s = session;
  if (ghostElement === null || s === null) return;
  const { width, height } = s.origin;
  ghostElement.style.transform = `translate3d(${point.x - width / 2}px, ${point.y - height / 2}px, 0) scale(${scale})`;
};

/** The drag layer calls this with its ghost element (or null when it goes away). */
export const setGhostElement = (element: HTMLElement | null): void => {
  ghostElement = element;
  if (element !== null && session?.started === true) positionGhost(lastPoint);
};

const nearBelt = (point: Point, slotRects: readonly Rect[]): boolean => {
  const first = slotRects[0];
  if (first === undefined) return false;
  const margin = first.width;
  const left = Math.min(...slotRects.map((r) => r.left)) - margin;
  const top = Math.min(...slotRects.map((r) => r.top)) - margin;
  const right = Math.max(...slotRects.map((r) => r.left + r.width)) + margin;
  const bottom = Math.max(...slotRects.map((r) => r.top + r.height)) + margin;
  return point.x >= left && point.x <= right && point.y >= top && point.y <= bottom;
};

const detach = (): void => {
  window.removeEventListener('pointermove', onMove);
  window.removeEventListener('pointerup', onUp);
  window.removeEventListener('pointercancel', onCancel);
  document.removeEventListener('keydown', onKey);
};

const teardown = (): void => {
  detach();
  session = null;
  document.body.classList.remove('is-dragging');
  useDragStore.getState().end();
};

/** Slides the ghost back to where it came from, then ends the drag. */
const returnToOrigin = (): void => {
  const s = session;
  detach();
  if (s === null || ghostElement === null || prefersReducedMotion()) {
    teardown();
    return;
  }
  ghostElement.style.transition = `transform ${RETURN_MS}ms ease-out`;
  positionGhost({ x: s.origin.left + s.origin.width / 2, y: s.origin.top + s.origin.height / 2 }, 1);
  setTimeout(teardown, RETURN_MS + 10);
};

const startDrag = (s: Session): void => {
  if (handlers === null) {
    teardown();
    return;
  }
  const info = handlers.rules();
  s.rules = { canAdd: info.canAdd, canRemove: info.canRemove };
  const slotRects = Array.from(document.querySelectorAll<HTMLElement>('.belt__item')).map((el) =>
    toRect(el.getBoundingClientRect()),
  );
  // The message area above the belt doubles as the trash zone while a slot is being dragged. On the phone layout that area is a thin
  // strip (the picker panel may sit there), so the trash zone is a band just above the belt strip instead ([data-trash-above]).
  const nudge = document.querySelector<HTMLElement>('.nudge');
  const above = document.querySelector<HTMLElement>('[data-trash-above]');
  let trash: Rect | null = null;
  if (s.source.kind === 'SLOT') {
    if (above !== null) {
      const r = above.getBoundingClientRect();
      trash = { left: r.left + 8, top: r.top - TRASH_BAND_PX - 8, width: r.width - 16, height: TRASH_BAND_PX };
    } else if (nudge !== null) {
      trash = toRect(nudge.getBoundingClientRect());
    }
  }
  s.geometry = { slotRects, filled: info.filled, trash };
  s.started = true;
  document.body.classList.add('is-dragging');
  window.getSelection()?.removeAllRanges();
  useDragStore.getState().begin({
    active: s.source,
    ghost: { ...s.visual, width: s.origin.width, height: s.origin.height },
    trashRect: trash,
    canRemove: info.canRemove,
    slotRects,
    filled: info.filled,
  });
};

function onMove(event: PointerEvent): void {
  const s = session;
  if (s === null || event.pointerId !== s.pointerId) return;
  const point = { x: event.clientX, y: event.clientY };
  lastPoint = point;
  if (!s.started) {
    if (!exceedsThreshold(s.start, point)) return;
    startDrag(s);
    if (!s.started) return;
  }
  positionGhost(point);
  const geometry = s.geometry;
  if (geometry === null) return;
  s.result = resolveDropSticky(s.source, point, geometry, s.rules, s.result);
  useDragStore.getState().setResult(s.result);
}

function onUp(event: PointerEvent): void {
  const s = session;
  if (s === null || event.pointerId !== s.pointerId) return;
  if (!s.started || s.geometry === null || handlers === null) {
    teardown(); // a tap: the click handler does the work
    return;
  }
  const point = { x: event.clientX, y: event.clientY };
  // Same sticky rule as the preview, so the drop is exactly what was shown.
  const result = resolveDropSticky(s.source, point, s.geometry, s.rules, s.result);
  clickGuardUntil = performance.now() + CLICK_GUARD_MS;

  if (result.kind === 'NONE') {
    if (s.source.kind === 'STICKER' && !s.rules.canAdd && nearBelt(point, s.geometry.slotRects)) {
      handlers.onBlocked('FULL');
    } else if (
      s.source.kind === 'SLOT' &&
      s.geometry.trash !== null &&
      containsPoint(s.geometry.trash, point) &&
      !s.rules.canRemove
    ) {
      handlers.onBlocked('MIN');
    }
    returnToOrigin();
    return;
  }

  const apply = handlers;
  teardown();
  if (result.kind === 'MOVE') apply.onMove(result.from, result.to);
  else if (result.kind === 'INSERT') apply.onInsert(result.at, result.type);
  else apply.onTrash(result.index);
}

function onCancel(event: PointerEvent): void {
  const s = session;
  if (s === null || event.pointerId !== s.pointerId) return;
  clickGuardUntil = performance.now() + CLICK_GUARD_MS;
  if (s.started) returnToOrigin();
  else teardown();
}

function onKey(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || session === null) return;
  if (session.started) returnToOrigin();
  else teardown();
}

/** Call from `onPointerDown` of a draggable slot or card. */
export const startPress = (
  event: ReactPointerEvent<HTMLElement>,
  source: DragSource,
  visual: GhostVisual,
): void => {
  if (session !== null || handlers === null) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  const origin = toRect(event.currentTarget.getBoundingClientRect());
  const start = { x: event.clientX, y: event.clientY };
  lastPoint = start;
  session = { source, visual, pointerId: event.pointerId, start, started: false, origin, geometry: null, rules: { canAdd: true, canRemove: true }, result: { kind: 'NONE' } };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
  document.addEventListener('keydown', onKey);
};

