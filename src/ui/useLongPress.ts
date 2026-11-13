import { useCallback, useEffect, useRef } from 'react';
import type { PointerEvent } from 'react';

/** Hold time (ms) before a press counts as a long-press. */
export const LONG_PRESS_MS = 550;
/** Movement (px) that cancels a long-press. */
const MOVE_TOLERANCE_PX = 8;

export interface LongPressHandlers {
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLElement>) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onPointerLeave: () => void;
  onContextMenu: (event: { preventDefault: () => void }) => void;
}

/**
 * Detects a press-and-hold (without movement) on touch, pen or mouse. Use it to show a
 * description without triggering the tap action: `consumed()` is true once, right after a
 * long-press fired, and a click handler should return early when it is.
 */
export function useLongPress(onLongPress: () => void): { handlers: LongPressHandlers; consumed: () => boolean } {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const callback = useRef(onLongPress);

  useEffect(() => {
    callback.current = onLongPress;
  }, [onLongPress]);

  const cancel = useCallback((): void => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  }, []);

  // No timer may outlive the component.
  useEffect(() => cancel, [cancel]);

  const handlers: LongPressHandlers = {
    onPointerDown: (event) => {
      fired.current = false;
      cancel();
      start.current = { x: event.clientX, y: event.clientY };
      timer.current = setTimeout(() => {
        timer.current = null;
        fired.current = true;
        callback.current();
      }, LONG_PRESS_MS);
    },
    onPointerMove: (event) => {
      const origin = start.current;
      if (origin === null) return;
      if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > MOVE_TOLERANCE_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    // Long-press opens the browser menu on some touch devices; we use it for the description instead.
    onContextMenu: (event) => event.preventDefault(),
  };

  const consumed = (): boolean => {
    const wasFired = fired.current;
    fired.current = false;
    return wasFired;
  };

  return { handlers, consumed };
}

