import { ArrowUUpLeft } from '@phosphor-icons/react';
import { useEffect } from 'react';
import { getAudio } from '../audio';
import { useEditorStore } from '../store/editorStore';
import { UNDO_WINDOW_MS } from '../store/undoModel';
import type { UndoEntry } from '../store/undoModel';
import { useGameStore } from '../store/useGameStore';

const MESSAGES: Readonly<Record<UndoEntry['kind'], string>> = {
  BELT: 'Stickers changed',
  FACING: 'Start direction changed',
  PATIENCE: 'Patience changed',
};

/** Puts the value from before the edit back through the same store action the edit used. */
const applyUndo = (entry: UndoEntry): void => {
  const game = useGameStore.getState();
  if (entry.kind === 'BELT') game.setSpeciesBelt(entry.species, entry.previous);
  else if (entry.kind === 'FACING') game.setFacing(entry.species, entry.previous);
  else game.setPatience(entry.species, entry.previous);
};

/**
 * "Changed! Undo" for about 5 seconds after an edit. It sits at the top-left of the arena, away
 * from the dock (belt, toybox, Play) and from the popover. Several quick edits share one toast.
 */
export function UndoToast() {
  const undo = useEditorStore((s) => s.undo);
  const clearUndo = useEditorStore((s) => s.clearUndo);
  const clearSelection = useEditorStore((s) => s.clearSelection);
  const expiresAt = undo?.expiresAt ?? null;

  useEffect(() => {
    if (expiresAt === null) return;
    const id = setTimeout(clearUndo, Math.max(0, expiresAt - Date.now()));
    return () => clearTimeout(id);
  }, [expiresAt, clearUndo]);

  if (undo === null) return null;

  return (
    <div className="undo-toast" role="status" aria-live="polite">
      <span>{MESSAGES[undo.kind]}</span>
      <button
        type="button"
        className="nb-button undo-toast__button"
        onClick={() => {
          applyUndo(undo);
          clearUndo();
          clearSelection();
          getAudio().play('undo'); // after the edit, which cancels pending sounds
        }}
      >
        <ArrowUUpLeft size={24} weight="bold" aria-hidden="true" />
        Undo
      </button>
      <span
        key={undo.expiresAt}
        className="undo-toast__timer"
        style={{ animationDuration: `${UNDO_WINDOW_MS}ms` }}
        aria-hidden="true"
      />
    </div>
  );
}
