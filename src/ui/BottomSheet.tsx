import { X } from '@phosphor-icons/react';
import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  /** The sheet's heading; also its accessible name. */
  title: string;
  children: ReactNode;
}

/**
 * The game's sheet convention (decision D40): a native `<dialog>` opened with `showModal()`, so the browser
 * provides the focus trap, Escape to close and the dimmed backdrop. On a portrait screen it rises from the very
 * bottom edge over everything, including the control bar; on a wider screen it is a centered card. It has a
 * heading and a 48 px Close button, and a tap on the backdrop closes it. The lessons sheet and the level card use it.
 */
export function BottomSheet({ open, onClose, title, children }: BottomSheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="bottom-sheet"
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
      {children}
    </dialog>
  );
}
