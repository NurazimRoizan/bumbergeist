import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { placePopover } from './popoverPlacement';
import type { Placement } from './popoverPlacement';

const GAP = 10;
const INSETS = { top: 8, right: 8, bottom: 8, left: 8 } as const;

export interface HeaderPopover {
  readonly open: boolean;
  toggle(): void;
  close(returnFocus: boolean): void;
  readonly anchorRef: React.RefObject<HTMLButtonElement | null>;
  readonly popoverRef: React.RefObject<HTMLDivElement | null>;
  /** The control that gets focus when the menu opens. */
  readonly firstRef: React.RefObject<HTMLButtonElement | null>;
  readonly style: CSSProperties | undefined;
  /** `base` plus a measuring modifier until the menu has been placed. */
  className(base: string): string;
}

/**
 * A small menu that drops from a header button: opens on a plain tap or click, is placed with `placePopover`
 * after it has been measured (and again on resize), focuses its first control, and closes on a tap outside or
 * Escape (Escape hands focus back to the button).
 */
export function useHeaderPopover(): HeaderPopover {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const firstRef = useRef<HTMLButtonElement | null>(null);

  const close = useCallback((returnFocus: boolean): void => {
    setOpen(false);
    setPlacement(null);
    if (returnFocus) anchorRef.current?.focus();
  }, []);

  const toggle = useCallback((): void => {
    if (open) close(false);
    else setOpen(true);
  }, [open, close]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const measure = (): void => {
      const anchor = anchorRef.current?.getBoundingClientRect();
      const popover = popoverRef.current;
      if (!anchor || !popover) return;
      setPlacement(
        placePopover({
          anchor: { left: anchor.left, top: anchor.top, width: anchor.width, height: anchor.height },
          size: { width: popover.offsetWidth, height: popover.offsetHeight },
          viewport: { width: window.innerWidth, height: window.innerHeight },
          insets: INSETS,
          keepClear: [],
          gap: GAP,
        }),
      );
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [open]);

  const placed = placement !== null;
  useEffect(() => {
    if (open && placed) firstRef.current?.focus();
  }, [open, placed]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target;
      if (target instanceof Node && (popoverRef.current?.contains(target) || anchorRef.current?.contains(target))) return;
      close(false);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close(true);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, close]);

  return {
    open,
    toggle,
    close,
    anchorRef,
    popoverRef,
    firstRef,
    style: placement ? { left: Math.round(placement.x), top: Math.round(placement.y) } : undefined,
    className: (base) => (placed ? base : `${base} ${base}--measuring`),
  };
}
