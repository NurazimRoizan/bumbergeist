import { useEffect, useMemo } from 'react';
import { buildCellViews } from '../store/viewModel';
import { useGameStore } from '../store/useGameStore';
import { useThemeStore } from '../store/themeStore';
import { CritterSegment } from './CritterSegment';
import { createThemeSwap } from './critters/themeSwap';
import { useSceneRegistry } from './sceneRegistry';
import { useSceneThemeStore } from './sceneThemeStore';

const SWAP_MS = 160;

const prefersReducedMotion = (): boolean => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Standalone theme change for the creatures: on a switch, every creature shrinks away, the scene theme changes
 * (so the new models mount while invisible), then they grow back. Runs outside React's render path.
 *
 * TEMPORARY: themed-scene-fx task 6.2 (ThemeTransition) takes over this job and REMOVES this hook. The two must
 * never run together.
 */
function useThemeSwap(): void {
  const registry = useSceneRegistry();
  useEffect(() => {
    if (!registry) return undefined;
    const swap = createThemeSwap(registry);
    let frame = 0;
    const toFinalTheme = (): void => useSceneThemeStore.getState().setSceneThemeId(useThemeStore.getState().themeId);
    const unsubscribe = useThemeStore.subscribe(
      (state) => state.themeEpoch,
      () => {
        swap.cancel();
        cancelAnimationFrame(frame);
        if (prefersReducedMotion()) {
          toFinalTheme();
          swap.grow(0);
          return;
        }
        swap.shrink(SWAP_MS, () => {
          // Read the theme at the midpoint, so a rapid toggle always lands on the final one.
          toFinalTheme();
          // One frame later, so the new models are mounted (still tiny) before they grow.
          frame = requestAnimationFrame(() => swap.grow(SWAP_MS));
        });
      },
    );
    // The scene may have been created after a theme change (or restored): catch up without animation.
    toFinalTheme();
    return () => {
      unsubscribe();
      cancelAnimationFrame(frame);
      swap.cancel();
      swap.grow(0);
    };
  }, [registry]);
}

/** Renders one segment slot per board cell from the current match state. */
export function CritterLayer() {
  useThemeSwap();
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
