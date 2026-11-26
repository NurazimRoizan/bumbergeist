import { ArrowCounterClockwise } from '@phosphor-icons/react';
import { useEffect, useRef } from 'react';
import { BottomSheet } from './BottomSheet';

interface SandboxSheetProps {
  open: boolean;
  onClose: () => void;
  onStartOver: () => void;
}

/**
 * What the header button opens in the sandbox (owner, D114): one action, Start over, which puts the sandbox back to how
 * it began. The sheet is its own question, so keeping the setup is the default: it has the focus, and every way of
 * dismissing the sheet keeps the setup.
 */
export function SandboxSheet({ open, onClose, onStartOver }: SandboxSheetProps) {
  const keepRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) keepRef.current?.focus();
  }, [open]);

  return (
    <BottomSheet open={open} onClose={onClose} title="Sandbox">
      <p className="confirm-sheet__text">Start over puts both belts, the start cells, the facings and the sticker tries back to how they began.</p>
      <div className="confirm-sheet__buttons">
        <button ref={keepRef} type="button" className="nb-button nb-button--go" onClick={onClose}>
          Keep my setup
        </button>
        <button type="button" className="nb-button sandbox-sheet__start-over" onClick={onStartOver}>
          <ArrowCounterClockwise size={22} weight="bold" aria-hidden="true" />
          <span>Start over</span>
        </button>
      </div>
    </BottomSheet>
  );
}
