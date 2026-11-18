import { X } from '@phosphor-icons/react';
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

interface PickerPanelProps {
  /** Accessible name of the panel. */
  label: string;
  /** One line above the content: a sticker's description, a hint, or "which way?". */
  text: string;
  /** The critter size as shown ("Size 3") and as spoken ("Critter Size: 3 Tiles"). */
  sizeText: string;
  sizeLabel: string;
  /** Move focus to the first sticker card on open (keyboard users). */
  takeFocus: boolean;
  onClose: () => void;
  children: ReactNode;
}

/**
 * The phone layout's panel over the bottom of the arena (decision D41). It holds the sticker cards, or the
 * direction cross of the selected slot, under a one-line header with the critter size and a Close button.
 * It is not a modal: the belt strip under it stays tappable, so a card can be dragged straight onto a slot.
 * It does not take layout space, so the 3D board never resizes when it opens or closes.
 */
export function PickerPanel({ label, text, sizeText, sizeLabel, takeFocus, onClose, children }: PickerPanelProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!takeFocus) return;
    ref.current?.querySelector<HTMLElement>('.sticker-card')?.focus();
  }, [takeFocus]);

  return (
    <div ref={ref} className="picker-panel" role="group" aria-label={label}>
      <div className="picker-panel__head">
        <p className="picker-panel__text">{text}</p>
        <span className="picker-panel__size" aria-label={sizeLabel}>
          {sizeText}
        </span>
        <button type="button" className="picker-panel__close" aria-label="Close" onClick={onClose}>
          <span className="picker-panel__close-dot" aria-hidden="true">
            <X size={16} weight="bold" />
          </span>
        </button>
      </div>
      {children}
    </div>
  );
}
