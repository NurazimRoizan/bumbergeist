import { animate } from 'animejs';
import type { JSAnimation } from 'animejs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AdditiveBlending, Color, NormalBlending, Object3D, PlaneGeometry } from 'three';
import type { InstancedMesh } from 'three';
import { THEMES } from '../../ui/theme/themes';
import { useSceneThemeStore } from '../sceneThemeStore';
import { isPageIdle, onPageIdleChange } from '../pageActivity';
import { CAMERA_TILT_DEG, themeParticles } from './particleLayout';
import type { Particle } from './particleLayout';
import { getParticleFade } from './particleFade';
import { LOOP_MS, particlePose } from './particleMotion';
import type { ParticlePose } from './particleMotion';
import { createSpriteTexture } from './particleTextures';
import type { SpriteKind } from './particleTextures';
import type { ParticleKind, ParticleSpec, SceneThemeKey } from './sceneConfig';

/**
 * Ambient particles (themed-scene-fx design section 5): fireflies and wisps at night; shimmering soap bubbles and
 * twinkling sparkles by day.
 *
 * Each particle is a soft sprite (a flat quad facing the fixed camera). One InstancedMesh per sprite kind, so night costs
 * one draw call and day two (design said one per theme; the two kinds need different textures). One anime.js animation on
 * a plain clock writes every instance matrix by ref; no React state holds particle data and nothing runs in `useFrame`.
 * Only the layer for `sceneThemeId` is mounted, so it is disposed when the theme changes away.
 *
 * Not created under `prefers-reduced-motion`; the clock pauses while the tab is hidden.
 */

/** Which sprite a kind uses. */
const SPRITES: Readonly<Record<ParticleKind, SpriteKind>> = {
  fireflies: 'glow',
  wisps: 'glow',
  bubbles: 'bubble',
  sparkles: 'sparkle',
};

const dummy = new Object3D();
const pose: ParticlePose = { x: 0, y: 0, z: 0, scale: 0 };
const tint = new Color();

const useReducedMotion = (): boolean => {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = (): void => setReduced(query.matches);
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);
  return reduced;
};

interface Group {
  readonly sprite: SpriteKind;
  readonly additive: boolean;
  readonly opacity: number;
  readonly particles: readonly Particle[];
  /** Instance radius per particle. */
  readonly sizes: readonly number[];
  /** Tint per particle, with the opacity folded in when the blending is additive. */
  readonly colors: readonly Color[];
}

/** Splits a theme's particles into one group per sprite kind (and so per draw call). */
const buildGroups = (theme: SceneThemeKey): readonly Group[] => {
  const specs: readonly ParticleSpec[] = THEMES[theme].scene.particles;
  const all = themeParticles(theme);
  // Night: light adds up (glowing). Day: adding light to a bright sky does nothing, so the particles are drawn normally.
  const additive = THEMES[theme].mode === 'dark';
  const bySprite = new Map<SpriteKind, { additive: boolean; opacity: number; particles: Particle[]; sizes: number[]; colors: Color[] }>();
  const counters = new Map<ParticleKind, number>();
  for (const p of all) {
    const spec = specs.find((s) => s.kind === p.kind);
    if (!spec) continue;
    const sprite = SPRITES[p.kind];
    let group = bySprite.get(sprite);
    if (!group) {
      group = { additive, opacity: spec.opacity, particles: [], sizes: [], colors: [] };
      bySprite.set(sprite, group);
    }
    const n = counters.get(p.kind) ?? 0;
    counters.set(p.kind, n + 1);
    const palette = spec.colors && spec.colors.length > 0 ? spec.colors : [spec.color];
    const color = new Color(palette[n % palette.length]);
    if (additive) color.multiplyScalar(spec.opacity);
    group.particles.push(p);
    group.sizes.push(spec.size);
    group.colors.push(color);
  }
  return [...bySprite.entries()].map(([sprite, g]) => ({ sprite, ...g }));
};

/** One flat quad of radius 1, tilted to face the fixed camera (which looks down at the board from CAMERA_TILT_DEG). */
const createQuad = (): PlaneGeometry => {
  const quad = new PlaneGeometry(2, 2);
  quad.rotateX(-(Math.PI / 2 - (CAMERA_TILT_DEG * Math.PI) / 180));
  return quad;
};

function ParticleLayer({ theme }: { theme: SceneThemeKey }) {
  const groups = useMemo(() => buildGroups(theme), [theme]);
  const quad = useMemo(() => createQuad(), []);
  const textures = useMemo(() => new Map(groups.map((g) => [g.sprite, createSpriteTexture(g.sprite)])), [groups]);
  const meshes = useRef<(InstancedMesh | null)[]>([]);

  useEffect(
    () => () => {
      quad.dispose();
      textures.forEach((texture) => texture.dispose());
    },
    [quad, textures],
  );

  useEffect(() => {
    const instances = meshes.current.slice(0, groups.length);
    // Tints never change, so write them once.
    groups.forEach((group, g) => {
      const mesh = instances[g];
      if (!mesh) return;
      group.colors.forEach((color, i) => mesh.setColorAt(i, tint.copy(color)));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });

    // Plain loops, so nothing is allocated per frame (requirement 8.2).
    const write = (t: number): void => {
      // ThemeTransition fades the layer by shrinking every instance (a plain number, no React state).
      const fade = getParticleFade();
      for (let g = 0; g < groups.length; g += 1) {
        const mesh = instances[g];
        if (!mesh) continue;
        const group = groups[g];
        for (let i = 0; i < group.particles.length; i += 1) {
          particlePose(group.particles[i], t, pose);
          dummy.position.set(pose.x, pose.y, pose.z);
          dummy.scale.setScalar(Math.max(group.sizes[i] * pose.scale * fade, 0.0001));
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    };
    const clock = { t: 0 };
    write(0);
    const animation: JSAnimation = animate(clock, {
      t: [0, 1],
      duration: LOOP_MS,
      loop: true,
      ease: 'linear',
      onUpdate: () => write(clock.t),
    });
    // Paused while the tab is hidden or the home screen covers the game screen.
    const onIdleChange = (): void => {
      if (isPageIdle()) animation.pause();
      else animation.play();
    };
    const stopListening = onPageIdleChange(onIdleChange);
    onIdleChange();
    return () => {
      stopListening();
      animation.cancel();
    };
  }, [groups]);

  return (
    <>
      {groups.map((group, g) => (
        <instancedMesh
          key={group.sprite}
          ref={(mesh) => {
            meshes.current[g] = mesh;
          }}
          args={[quad, undefined, group.particles.length]}
          frustumCulled={false}
          renderOrder={1}
        >
          <meshBasicMaterial
            map={textures.get(group.sprite)}
            transparent
            opacity={group.additive ? 1 : group.opacity}
            depthWrite={false}
            blending={group.additive ? AdditiveBlending : NormalBlending}
          />
        </instancedMesh>
      ))}
    </>
  );
}

/** The particle layer of the theme the scene is showing. */
export function AmbientParticles() {
  const sceneThemeId = useSceneThemeStore((s) => s.sceneThemeId);
  const reduced = useReducedMotion();
  if (reduced) return null;
  return <ParticleLayer key={sceneThemeId} theme={sceneThemeId} />;
}
