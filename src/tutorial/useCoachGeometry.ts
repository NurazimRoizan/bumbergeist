import { useEffect, useState } from 'react';
import type { Insets, Rect, Size } from './placement';
import type { TourAnchor } from './tutorialScript';

/** The smallest margin the bubble keeps from the edge of the screen, on top of the browser's safe-area insets. */
const EDGE_MARGIN = 8;

const sameRect = (a: Rect | null, b: Rect | null): boolean =>
  a === b || (a !== null && b !== null && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5);

/**
 * The on-screen rectangle of the element a step points at (`data-tour="..."`), or null when the step has no anchor or
 * the element is not in the page yet (the direction cross appears only after the slot is tapped), is hidden, or has no
 * size. It is read once per animation frame while the step shows, which follows layout changes, rotation, the browser's
 * address bar and the panel swapping without any observer bookkeeping; React state changes only when the rectangle moves
 * by at least half a pixel. This is a DOM `requestAnimationFrame`, not the 3D render loop.
 */
export function useAnchorRect(anchor: TourAnchor): Rect | null {
  return useElementRect(anchor === 'none' ? null : `[data-tour="${anchor}"]`);
}

/** The same for any element found by a CSS selector (null: none). Used for the part of an anchor the hand points at. */
export function useElementRect(selector: string | null): Rect | null {
  // The selector is stored with its rectangle, so a rectangle measured for the previous step is never used for this one.
  const [measured, setMeasured] = useState<{ selector: string | null; rect: Rect | null }>({ selector: null, rect: null });

  useEffect(() => {
    if (selector === null) return undefined;
    let frame = 0;
    const measure = (): void => {
      const element = document.querySelector<HTMLElement>(selector);
      const box = element?.getBoundingClientRect();
      const next: Rect | null = box && box.width > 0 && box.height > 0 ? { x: box.x, y: box.y, width: box.width, height: box.height } : null;
      setMeasured((previous) => (previous.selector === selector && sameRect(previous.rect, next) ? previous : { selector, rect: next }));
      frame = requestAnimationFrame(measure);
    };
    measure();
    return () => cancelAnimationFrame(frame);
  }, [selector]);

  return selector !== null && measured.selector === selector ? measured.rect : null;
}
const readViewport = (): Size => ({ width: window.innerWidth, height: window.innerHeight });

/** The viewport size, following resizes and rotation. */
export function useViewport(): Size {
  const [size, setSize] = useState<Size>(readViewport);
  useEffect(() => {
    const update = (): void => setSize((previous) => {
      const next = readViewport();
      return previous.width === next.width && previous.height === next.height ? previous : next;
    });
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);
  return size;
}

/** The browser's safe-area insets (notches, rounded corners) plus a small margin, read from CSS `env()`. */
export function readInsets(): Insets {
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.appendChild(probe);
  const style = getComputedStyle(probe);
  const px = (property: string): number => Number.parseFloat(style.getPropertyValue(property)) || 0;
  const insets: Insets = {
    top: px('padding-top') + EDGE_MARGIN,
    right: px('padding-right') + EDGE_MARGIN,
    bottom: px('padding-bottom') + EDGE_MARGIN,
    left: px('padding-left') + EDGE_MARGIN,
  };
  probe.remove();
  return insets;
}

/** The safe-area insets, read again when the window changes size or turns. */
export function useInsets(): Insets {
  const [insets, setInsets] = useState<Insets>(readInsets);
  useEffect(() => {
    const update = (): void => setInsets(readInsets());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);
  return insets;
}