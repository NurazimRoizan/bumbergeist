import { useEffect, useRef } from 'react';
import { BottomSheet } from '../BottomSheet';

interface GoHomeConfirmProps {
  open: boolean;
  /** The player wants to stay on the game (the safe answer: also Escape, the close button and a tap outside). */
  onStay: () => void;
  onGoHome: () => void;
}

/**
 * Asked when the player presses the browser Back button or makes the back gesture on the game screen (decision
 * D45), so an accidental gesture never takes them away from their match. Staying is the default: it has the focus
 * and every way of dismissing the sheet means "stay".
 */
export function GoHomeConfirm({ open, onStay, onGoHome }: GoHomeConfirmProps) {
  const stayRef = useRef<HTMLButtonElement>(null);

  // The sheet opens in its own effect (a child of this one, so it runs first); then the safe button takes focus.
  useEffect(() => {
    if (open) stayRef.current?.focus();
  }, [open]);

  return (
    <BottomSheet open={open} onClose={onStay} title="Go back home?">
      <p className="confirm-sheet__text">Your game will wait for you.</p>
      <div className="confirm-sheet__buttons">
        <button ref={stayRef} type="button" className="nb-button nb-button--go" onClick={onStay}>
          Keep playing
        </button>
        <button type="button" className="nb-button" onClick={onGoHome}>
          Go home
        </button>
      </div>
    </BottomSheet>
  );
}
