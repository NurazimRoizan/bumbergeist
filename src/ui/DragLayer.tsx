import { Trash } from '@phosphor-icons/react';
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { setGhostElement } from './drag/dragController';
import { useDragStore } from './drag/dragStore';
import { useDragPreview } from './drag/useDragPreview';

/**
 * What floats while a sticker is being dragged: the ghost that follows the pointer and, for a
 * slot being dragged, a trash zone drawn over the message area. The ghost's position is written
 * by the drag controller through a ref, so this component only re-renders when a drag starts,
 * ends, or the hover state changes.
 */
export function DragLayer() {
  const active = useDragStore((s) => s.active);
  const ghost = useDragStore((s) => s.ghost);
  const trashRect = useDragStore((s) => s.trashRect);
  const overTrash = useDragStore((s) => s.result.kind === 'TRASH');
  const slotRects = useDragStore((s) => s.slotRects);
  const preview = useDragPreview();
  const canRemove = useDragStore((s) => s.canRemove);

  if (active === null || ghost === null) return null;
  const gapRect = preview?.gap == null ? undefined : slotRects[preview.gap];

  const ghostStyle: CSSProperties & { '--slot'?: string } = {
    width: ghost.width,
    height: ghost.height,
    '--slot': `${ghost.width}px`,
  };

  return createPortal(
    <>
      {gapRect !== undefined && (
        <div
          className="drop-slot"
          style={{ left: gapRect.left, top: gapRect.top, width: gapRect.width, height: gapRect.height }}
          aria-hidden="true"
        />
      )}
      {active.kind === 'SLOT' && trashRect !== null && (
        <div
          className={`trash-zone${overTrash && canRemove ? ' trash-zone--hot' : ''}${canRemove ? '' : ' trash-zone--blocked'}`}
          style={{ left: trashRect.left, top: trashRect.top, width: trashRect.width, height: trashRect.height }}
          aria-hidden="true"
        >
          <Trash size={28} weight="bold" aria-hidden="true" />
          {canRemove ? 'Drop here to remove' : 'Keep at least 2 stickers'}
        </div>
      )}
      <div
        ref={setGhostElement}
        className={`nb-button slot slot--${ghost.category} drag-ghost`}
        style={ghostStyle}
        aria-hidden="true"
      >
        <span className="slot__icon">{ghost.emoji}</span>
      </div>
    </>,
    document.body,
  );
}

