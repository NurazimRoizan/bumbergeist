import { useMemo } from 'react';
import { buildCellViews } from '../store/viewModel';
import { useGameStore } from '../store/useGameStore';
import { CritterSegment } from './CritterSegment';

/** Renders one segment slot per board cell from the current match state. */
export function CritterLayer() {
  const sim = useGameStore((s) => s.sim);
  const views = useMemo(() => buildCellViews(sim), [sim]);

  return (
    <group>
      {views.map((view) => (
        <CritterSegment key={view.index} view={view} />
      ))}
    </group>
  );
}
