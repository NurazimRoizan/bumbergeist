import { useEffect, useMemo, useRef } from 'react';
import { DoubleSide } from 'three';
import type { BufferGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RingGeometry, Sprite } from 'three';
import type { SimulationState } from '../core';
import { TICK_MS, useGameStore } from '../store/useGameStore';
import { setEffectSettler } from './effectBridge';
import { createEffectRunner } from './effectRunner';
import type { EffectRunner, OverlayLooks, OverlayObjects } from './effectRunner';
import { planEffect } from './effects';
import type { OverlayLabel } from './effects';
import { getHammerTexture, getLabelTexture, getRingTexture } from './labelTextures';
import { useSceneRegistry } from './sceneRegistry';
import { useSceneThemeStore } from './sceneThemeStore';
import { ALL_LABELS, cueStyleOf } from './stage/cueStyle';

const LABELS = ALL_LABELS;
/** Thickness of the Peek beam strip, in tiles. */
const BEAM_WIDTH = 0.12;
/** A Critter has at most 6 cells, so six puffs cover any smash. */
const GHOST_COUNT = 6;
const GHOST_INDICES = Array.from({ length: GHOST_COUNT }, (_, i) => i);
/** Radius of the pooled puff sphere; effectRunner's GHOST_Y puts its center one radius above the floor. */
const POP_RADIUS = 0.35;
/** The ring's outer radius is the same in both themes (checked by cueStyle.test.ts); the texture is mapped onto it. */
const RING_INNER = 0.34;
const RING_OUTER = 0.48;

/**
 * Plays each published effect once. It renders the (hidden) pooled objects the
 * effects borrow, then listens to the store outside React's render path.
 * Every transform that animejs touches is set by ref; the JSX props here are
 * constants, so React re-renders can never snap an animation back.
 *
 * The look of the effects (ring, labels, hammer, puffs) follows `sceneThemeId`, the theme the scene is showing, and
 * changes together with the creatures. The pooled objects keep their identity across themes; only their textures and
 * material parameters are swapped by ref. Any effect still running is settled first, so nothing is left on screen.
 */
export function EffectPlayer() {
  const registry = useSceneRegistry();
  const sceneThemeId = useSceneThemeStore((s) => s.sceneThemeId);
  const ringRef = useRef<Mesh<RingGeometry, MeshBasicMaterial>>(null);
  const ghostRefs = useRef<(Mesh<BufferGeometry, MeshStandardMaterial> | null)[]>([]);
  const labelRefs = useRef<Partial<Record<OverlayLabel, Sprite | null>>>({});
  const hammerRef = useRef<Sprite>(null);
  const runnerRef = useRef<EffectRunner | null>(null);
  const beamRefs = useRef<(Mesh<PlaneGeometry, MeshBasicMaterial> | null)[]>([]);
  /** The scene's theme as the runner's looks read it, so a theme change needs no new runner. */
  const themeRef = useRef(sceneThemeId);

  const hammerTexture = useMemo(() => getHammerTexture(sceneThemeId), [sceneThemeId]);
  const ringTexture = useMemo(() => getRingTexture(sceneThemeId), [sceneThemeId]);
  const textures = useMemo(() => LABELS.map((label) => [label, getLabelTexture(sceneThemeId, label)] as const), [sceneThemeId]);

  // A theme change: finish whatever is playing, then give the ring and the puffs the new theme's look (by ref).
  useEffect(() => {
    themeRef.current = sceneThemeId;
    runnerRef.current?.settleAll();
    const { ring, popOut } = cueStyleOf(sceneThemeId);
    const ringMesh = ringRef.current;
    if (ringMesh) {
      ringMesh.material.color.set(ring.color);
      ringMesh.material.map = ringTexture;
      ringMesh.material.needsUpdate = true;
    }
    const bubbly = popOut.kind === 'bubbles';
    for (const ghost of ghostRefs.current) {
      if (!ghost) continue;
      ghost.material.color.set(popOut.color);
      // Smoke is a soft matte puff; bubbles are glossy, brighter and a little see-through.
      ghost.material.roughness = bubbly ? 0.15 : 1;
      ghost.material.emissive.set(popOut.color);
      ghost.material.emissiveIntensity = bubbly ? 0.35 : 0.15;
      ghost.material.needsUpdate = true;
    }
  }, [sceneThemeId, ringTexture]);

  useEffect(() => {
    const ring = ringRef.current;
    const ghosts = ghostRefs.current.filter((g): g is Mesh<BufferGeometry, MeshStandardMaterial> => g !== null);
    const sprites: Partial<Record<OverlayLabel, Sprite>> = {};
    for (const label of LABELS) {
      const sprite = labelRefs.current[label];
      if (sprite) sprites[label] = sprite;
    }
    const hammer = hammerRef.current;
    const beamA = beamRefs.current[0];
    const beamB = beamRefs.current[1];
    if (!registry || !ring || !hammer || !beamA || !beamB || LABELS.some((label) => !sprites[label])) return;

    const looks: OverlayLooks = {
      ring: (species) => ({
        color: cueStyleOf(themeRef.current).sides[species],
        map: getRingTexture(themeRef.current, species === 'ENEMY'),
      }),
      label: (label, species) => getLabelTexture(themeRef.current, label, species),
      beamColor: (species) => cueStyleOf(themeRef.current).sides[species],
    };
    const overlay: OverlayObjects = {
      ring,
      ghosts,
      labels: sprites as Readonly<Record<OverlayLabel, Sprite>>,
      hammer,
      beams: [beamA, beamB],
      looks,
    };
    const runner = createEffectRunner(registry.segments, overlay);
    runnerRef.current = runner;
    // ThemeTransition finishes any running effect through this, at the start of a theme change.
    setEffectSettler(runner.settleAll);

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
      runnerRef.current = null;
      setEffectSettler(null);
    };
  }, [registry]);

  return (
    <group>
      <mesh ref={ringRef} visible={false} rotation={[-Math.PI / 2, 0, 0]} renderOrder={9}>
        <ringGeometry args={[RING_INNER, RING_OUTER, 40]} />
        <meshBasicMaterial map={ringTexture} transparent depthTest={false} side={DoubleSide} />
      </mesh>

      {GHOST_INDICES.map((i) => (
        <mesh
          key={i}
          ref={(mesh: Mesh<BufferGeometry, MeshStandardMaterial> | null) => {
            ghostRefs.current[i] = mesh;
          }}
          visible={false}
        >
          <sphereGeometry args={[POP_RADIUS, 16, 12]} />
          <meshStandardMaterial transparent />
        </mesh>
      ))}

      {[0, 1].map((i) => (
        <mesh
          key={i}
          ref={(mesh: Mesh<PlaneGeometry, MeshBasicMaterial> | null) => {
            beamRefs.current[i] = mesh;
          }}
          visible={false}
          renderOrder={8}
        >
          <planeGeometry args={[1, BEAM_WIDTH]} />
          <meshBasicMaterial transparent depthTest={false} side={DoubleSide} />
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
