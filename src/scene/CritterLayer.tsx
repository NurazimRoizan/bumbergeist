import { useMemo } from 'react';
import { buildCellViews } from '../store/viewModel';
import { useGameStore } from '../store/useGameStore';
import { CritterSegment } from './CritterSegment';

/** Renders one segment slot per board cell from the current match state. */
export function CritterLayer() {
  const sim = useGameStore((s) => s.sim);
  const views = useMemo(() => buildCellViews(sim), [sim]);
  // Only a head's view carries a badge, so the little ones learn that their mother sleeps from here (requirement 3.5).
  const sleepingFamilies = useMemo(() => {
    const ids = new Set<string>();
    for (const view of views) if (view.kind === 'HEAD' && view.badge === 'SLEEPING' && view.critterId !== null) ids.add(view.critterId);
    return ids;
  }, [views]);

  return (
    <group>
      {views.map((view) => (
        <CritterSegment key={view.index} view={view} familySleeping={view.critterId !== null && sleepingFamilies.has(view.critterId)} />
      ))}
    </group>
  );
}
