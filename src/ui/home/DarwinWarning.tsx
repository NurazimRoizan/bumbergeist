import { Dna } from '@phosphor-icons/react';
import { BottomSheet } from '../BottomSheet';
import { DARWIN_TITLE, DARWIN_WARNING_BODY, DARWIN_WARNING_CONFIRM, DARWIN_WARNING_DECLINE, DARWIN_WARNING_LEAD } from './homeSlots';

interface DarwinWarningProps {
  open: boolean;
  onClose: () => void;
  /** The player chose to go in. */
  onConfirm: () => void;
}

/**
 * The heads-up before Darwin 1961 (the grown-up mode, unlike the rest of the game): a sheet that says the mode is a
 * hard programming challenge, with a way back (Not now, Close, Escape, a tap outside) and a way in.
 */
export function DarwinWarning({ open, onClose, onConfirm }: DarwinWarningProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title={DARWIN_TITLE}>
      <div className="darwin-warning">
        <Dna className="darwin-warning__icon" size={40} weight="bold" aria-hidden="true" />
        <p className="darwin-warning__lead">{DARWIN_WARNING_LEAD}</p>
        <p className="confirm-sheet__text">{DARWIN_WARNING_BODY}</p>
        <div className="confirm-sheet__buttons">
          <button type="button" className="nb-button" onClick={onClose}>
            {DARWIN_WARNING_DECLINE}
          </button>
          <button type="button" className="nb-button nb-button--go" onClick={onConfirm}>
            {DARWIN_WARNING_CONFIRM}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
