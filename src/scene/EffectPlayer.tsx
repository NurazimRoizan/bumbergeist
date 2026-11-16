import { useEffect, useMemo, useRef } from 'react';
import { DoubleSide } from 'three';
import type { BoxGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry, Sprite } from 'three';
import type { SimulationState } from '../core';
import { useThemeStore } from '../store/themeStore';
import { TICK_MS, useGameStore } from '../store/useGameStore';
import { COLORS } from '../ui/tokens';
import { getHammerTexture, getLabelTexture } from './badgeTextures';
import { createEffectRunner } from './effectRunner';
import type { OverlayObjects } from './effectRunner';
import { planEffect } from './effects';
import type { OverlayLabel } from './effects';
import { useSceneRegistry } from './sceneRegistry';

const LABELS: readonly OverlayLabel[] = ['BONK', 'MISS', 'ZZZ', 'SHELL', 'LOCK_LOST', 'TOO_FAR'];
/** A Critter has at most 6 cells, so six ghosts cover any smash. */
const GHOST_COUNT = 6;
const GHOST_INDICES = Array.from({ length: GHOST_COUNT }, (_, i) => i);

/**
 * Plays each published effect once. It renders the (hidden) pooled objects the
 * effects borrow, then listens to the store outside React's render path.
 * Every transform that animejs touches is set by ref; the JSX props here are
 * constants, so React re-renders can never snap an animation back.
 */
export function EffectPlayer() {
  const registry = useSceneRegistry();
  // Re-render on a theme switch: badge art and the ring/ghost colors are theme colors.
  const themeId = useThemeStore((s) => s.themeId);
  const ringRef = useRef<Mesh<RingGeometry, MeshBasicMaterial>>(null);
  const ghostRefs = useRef<(Mesh<BoxGeometry, MeshStandardMaterial> | null)[]>([]);
  const labelRefs = useRef<Partial<Record<OverlayLabel, Sprite | null>>>({});
  const hammerRef = useRef<Sprite>(null);
  const hammerTexture = useMemo(() => getHammerTexture(), []);
  const textures = useMemo(
    () => LABELS.map((label) => [label, getLabelTexture(label, themeId)] as const),
    [themeId],
  );

  useEffect(() => {
    const ring = ringRef.current;
    const ghosts = ghostRefs.current.filter((g): g is Mesh<BoxGeometry, MeshStandardMaterial> => g !== null);
    const [bonk, miss, zzz, shell, lockLost, tooFar] = LABELS.map((label) => labelRefs.current[label] ?? null);
    const hammer = hammerRef.current;
    if (!registry || !ring || !hammer || !bonk || !miss || !zzz || !shell || !lockLost || !tooFar) return;

    const overlay: OverlayObjects = {
      ring,
      ghosts,
      labels: { BONK: bonk, MISS: miss, ZZZ: zzz, SHELL: shell, LOCK_LOST: lockLost, TOO_FAR: tooFar },
      hammer,
    };
    const runner = createEffectRunner(registry.segments, overlay);

    let lastSeq = 0;
    let previous: SimulationState | null = null;

    const unsubscribe = useGameStore.subscribe(
      (s) => s.published,
      (published) => {
        // Reset / opponent / belt change: cancel everything and forget the numbering,
        // because the next match starts again at seq 1.
        if (published === null) {
          runner.settleAll();
          lastSeq = 0;
          previous = null;
          return;
        }
        if (published.seq === lastSeq) return;
        lastSeq = published.seq;

        runner.settleAll(); // finish the previous effect first (Step spam)
        const tickMs = TICK_MS[useGameStore.getState().speed];
        runner.run(planEffect(published.effect, published.state, previous, tickMs));
        previous = published.state;
      },
    );

    return () => {
      unsubscribe();
      runner.settleAll();
    };
  }, [registry]);

  return (
    <group>
      <mesh ref={ringRef} visible={false} rotation={[-Math.PI / 2, 0, 0]} renderOrder={9}>
        <ringGeometry args={[0.34, 0.48, 40]} />
        <meshBasicMaterial color={COLORS.peek} transparent depthTest={false} side={DoubleSide} />
      </mesh>

      {GHOST_INDICES.map((i) => (
        <mesh
          key={i}
          ref={(mesh: Mesh<BoxGeometry, MeshStandardMaterial> | null) => {
            ghostRefs.current[i] = mesh;
          }}
          visible={false}
        >
          <boxGeometry args={[0.86, 0.3, 0.86]} />
          <meshStandardMaterial color={COLORS.enemy} transparent />
        </mesh>
      ))}

      <sprite ref={hammerRef} visible={false} renderOrder={12}>
        <spriteMaterial map={hammerTexture} transparent depthTest={false} />
      </sprite>

      {textures.map(([label, texture]) => (
        <sprite
          key={label}
          ref={(sprite: Sprite | null) => {
            labelRefs.current[label] = sprite;
          }}
          visible={false}
          renderOrder={11}
        >
          <spriteMaterial map={texture} transparent depthTest={false} />
        </sprite>
      ))}
    </group>
  );
}
