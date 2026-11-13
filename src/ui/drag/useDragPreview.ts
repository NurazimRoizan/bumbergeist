import { useMemo } from 'react';
import { previewLayout } from './dragModel';
import type { Preview } from './dragModel';
import { useDragStore } from './dragStore';

/** The belt as it would look if the current drag were dropped now, or null when nothing is being dragged. */
export function useDragPreview(): Preview | null {
  const active = useDragStore((s) => s.active);
  const result = useDragStore((s) => s.result);
  const filled = useDragStore((s) => s.filled);
  return useMemo(() => (active === null ? null : previewLayout(active, result, filled)), [active, result, filled]);
}
