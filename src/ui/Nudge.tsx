import { useEffect } from 'react';
import { getSticker } from '../core';
import type { StickerType } from '../core';
import { useEditorStore } from '../store/editorStore';

/** How long a "why not" message stays. */
const NOTICE_MS = 3500;

interface NudgeProps {
  /** Friendly nudge shown until fixed (for example "Add a hammer"); empty for none. */
  hint: string;
  /** Text shown when no sticker description is selected (for example the sandbox start-tile tip). */
  idleCaption: string;
  /** The sticker whose description to show, or null. */
  captionType: StickerType | null;
}

/**
 * One reserved area above the belt (two lines, so nothing below it ever moves). Top line: a
 * short "why not" notice, else the hint. Bottom line: what the last touched sticker does.
 */
export function Nudge({ hint, idleCaption, captionType }: NudgeProps) {
  const notice = useEditorStore((s) => s.notice);
  const clearNotice = useEditorStore((s) => s.clearNotice);

  useEffect(() => {
    if (notice === null) return;
    const id = setTimeout(clearNotice, NOTICE_MS);
    return () => clearTimeout(id);
  }, [notice, clearNotice]);

  const caption = captionType === null ? idleCaption : getSticker(captionType).tooltip;

  return (
    <div className="nudge">
      <p className="nudge__line" role="status">
        {notice !== null ? (
          <span className="nudge__notice">{notice}</span>
        ) : (
          <span className="nudge__hint">{hint}</span>
        )}
      </p>
      <p className="nudge__line nudge__caption">{caption}</p>
    </div>
  );
}
