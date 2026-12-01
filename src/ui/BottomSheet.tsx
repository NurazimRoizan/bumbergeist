import { X } from '@phosphor-icons/react';
import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  /** The sheet's heading; also its accessible name. */
  title: string;
  children: ReactNode;
  /**
   * Drawer mode (spec darwin-game-shell): ottom rises from the bottom edge to at most 85% of the stage, side
   * slides in from the right edge. Left out, the sheet is the game's usual centered card. The content then sits in a
   * body that scrolls by itself, remembering its place while the drawer is closed.
   */
  placement?: 'bottom' | 'side';
  /** A drawer that fills the screen from the bottom, with a body that does not scroll by itself (the content does). */
  tall?: boolean;
}

/**
 * The game's sheet convention (decision D40): a native `<dialog>` opened with `showModal()`, so the browser
 * provides the focus trap, Escape to close and the dimmed backdrop. On a portrait screen it rises from the very
 * bottom edge over everything, including the control bar; on a wider screen it is a centered card. It has a
 * heading and a 48 px Close button, and a tap on the backdrop closes it. The lessons sheet and the level card use it.
 */
export function BottomSheet({ open, onClose, title, children, placement, tall }: BottomSheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const scrolled = useRef(0);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    const body = bodyRef.current;
    if (open && !dialog.open) {
      dialog.showModal();
      if (body !== null) body.scrollTop = scrolled.current;
    }
    if (!open && dialog.open) {
      if (body !== null) scrolled.current = body.scrollTop;
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={placement === undefined ? 'bottom-sheet' : `bottom-sheet bottom-sheet--drawer bottom-sheet--${placement}${tall === true ? ' bottom-sheet--tall' : ''}`}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        // A click on the dialog element itself (not its content) is a click on the backdrop.
        if (event.target === ref.current) onClose();
      }}
    >
      <div className="bottom-sheet__header">
        <h2 id={titleId} className="bottom-sheet__title">
          {title}
        </h2>
        <button type="button" className="nb-button icon-button" aria-label="Close" onClick={onClose}>
          <X size={26} weight="bold" aria-hidden="true" />
        </button>
      </div>
      {placement === undefined ? children : (
        <div ref={bodyRef} className="bottom-sheet__body">
          {children}
        </div>
      )}
    </dialog>
  );
}
