import { useState } from 'react';
import { useDarwinStore } from '../../store/darwinRuntime';
import { BottomSheet } from '../BottomSheet';
import { isDirty } from './editorModel';

/** True when the editor holds changes that are not saved. */
export const editorIsDirty = (): boolean => {
  const { editor } = useDarwinStore.getState();
  return isDirty(editor.text, editor.savedText, editor.name, editor.savedName);
};

interface PendingOpen {
  readonly id: string | null;
  readonly text?: string;
}

/**
 * Opening another program in the editor, with "Throw away your changes?" first when there are unsaved changes
 * (requirement 8.6). Returns the request function and the sheet to render.
 */
export function useOpenInEditor(onOpened?: () => void) {
  const [pending, setPending] = useState<PendingOpen | null>(null);
  const openNow = (request: PendingOpen): void => {
    useDarwinStore.getState().openInEditor(request.id, request.text);
    onOpened?.();
  };
  const request = (id: string | null, text?: string): void => {
    const next = text === undefined ? { id } : { id, text };
    if (editorIsDirty()) setPending(next);
    else openNow(next);
  };
  const name = useDarwinStore((s) => s.editor.name);
  const sheet = (
    <BottomSheet open={pending !== null} onClose={() => setPending(null)} title="Throw away your changes?">
      <p className="confirm-sheet__text">&quot;{name}&quot; has changes that are not saved.</p>
      <div className="confirm-sheet__buttons">
        <button type="button" className="nb-button nb-button--go" onClick={() => setPending(null)}>
          Keep editing
        </button>
        <button
          type="button"
          className="nb-button"
          onClick={() => {
            if (pending !== null) openNow(pending);
            setPending(null);
          }}
        >
          Throw them away
        </button>
      </div>
    </BottomSheet>
  );
  return { request, sheet };
}
