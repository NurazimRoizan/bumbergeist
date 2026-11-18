import { animate } from 'animejs';
import type { JSAnimation } from 'animejs';
import { useEffect, useMemo, useRef } from 'react';
import type { BufferGeometry, Group, Mesh } from 'three';
import { mergeParts, place } from '../critters/geometry/shared';
import { useSceneThemeStore } from '../sceneThemeStore';
import { isPageIdle, onPageIdleChange } from '../pageActivity';
import { buildProp, createFlameGeometry } from './propBuilders';
import { propsLayout } from './propsLayout';
import type { SceneThemeKey } from './sceneConfig';
import { registerThemeGroup } from './themeGroups';
import { THEMES } from '../../ui/theme/themes';

/**
 * The decorative props around the board (themed-scene-fx design section 4). Each theme's props are baked into ONE solid
 * geometry and ONE glow geometry at their layout positions, so a theme costs two draw calls plus one per candle flame.
 * Both themes exist; only the one for `sceneThemeId` is visible (the scale pop between them is added by ThemeTransition,
 * task 6.2). Props are static; only the candle flames move, through anime.js on the flame meshes' own refs.
 */

interface FlamePlacement {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
}

interface ThemeProps {
  readonly solid: BufferGeometry;
  readonly glow: BufferGeometry | null;
  readonly flames: readonly FlamePlacement[];
}

/** Bakes every prop of a theme at its slot (scale, then turn, then move). */
const buildThemeProps = (theme: SceneThemeKey): ThemeProps => {
  const solids: BufferGeometry[] = [];
  const glows: BufferGeometry[] = [];
  const flames: FlamePlacement[] = [];
  for (const p of propsLayout(theme)) {
    const parts = buildProp(p.kind);
    const at = { x: p.x, z: p.z, ry: p.rotationY, sx: p.scale, sy: p.scale, sz: p.scale };
    solids.push(place(parts.solid, at));
    if (parts.glow) glows.push(place(parts.glow, at));
    if (parts.flame) {
      // Flames are single points on the prop's axis, so only the scale and the slot position matter.
      flames.push({ x: p.x + parts.flame.x * p.scale, y: parts.flame.y * p.scale, z: p.z + parts.flame.z * p.scale, scale: p.scale });
    }
  }
  return { solid: mergeParts(solids), glow: glows.length > 0 ? mergeParts(glows) : null, flames };
};

const prefersReducedMotion = (): boolean => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One theme's props. `active` is only used to run the flame flicker while the theme is showing. */
function ThemeProps({ theme, active }: { theme: SceneThemeKey; active: boolean }) {
  const built = useMemo(() => buildThemeProps(theme), [theme]);
  const flameGeometry = useMemo(() => createFlameGeometry(), []);
  const flameRefs = useRef<(Mesh | null)[]>([]);
  const group = useRef<Group>(null);
  // ThemeTransition squashes this group down and pops it up (by ref) when the theme changes.
  useEffect(() => (group.current ? registerThemeGroup(theme, group.current) : undefined), [theme]);
  const light = THEMES[theme].mode === 'light';

  useEffect(
    () => () => {
      built.solid.dispose();
      built.glow?.dispose();
    },
    [built],
  );
  useEffect(() => () => flameGeometry.dispose(), [flameGeometry]);

  // Slow, small flicker (well under 3 Hz). Each flame gets its own period so they do not pulse together.
  useEffect(() => {
    if (!active || prefersReducedMotion()) return undefined;
    const animations: JSAnimation[] = [];
    const meshes = flameRefs.current.slice(0, built.flames.length);
    built.flames.forEach((flame, i) => {
      const mesh = meshes[i];
      if (!mesh) return;
      const pose = { s: 1 };
      const animation = animate(pose, {
        s: [0.9, 1.25],
        duration: 650 + i * 170,
        loop: true,
        alternate: true,
        ease: 'inOutSine',
        onUpdate: () => {
          mesh.scale.set(flame.scale * (2 - pose.s) * 0.9, flame.scale * pose.s, flame.scale * (2 - pose.s) * 0.9);
        },
      });
      animation.seek(i * 230);
      animations.push(animation);
    });
    // Paused while the tab is hidden or the home screen covers the game screen.
    const onIdleChange = (): void => {
      for (const animation of animations) {
        if (isPageIdle()) animation.pause();
        else animation.play();
      }
    };
    const stopListening = onPageIdleChange(onIdleChange);
    onIdleChange();
    return () => {
      stopListening();
      for (const animation of animations) animation.cancel();
      built.flames.forEach((flame, i) => meshes[i]?.scale.setScalar(flame.scale));
    };
  }, [active, built.flames]);

  return (
    <group ref={group} visible={active}>
      <mesh geometry={built.solid} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={light ? 0.45 : 0.8} metalness={0} />
      </mesh>
      {built.glow && (
        <mesh geometry={built.glow}>
          <meshBasicMaterial vertexColors />
        </mesh>
      )}
      {built.flames.map((flame, i) => (
        <mesh
          key={`flame${i}`}
          ref={(mesh) => {
            flameRefs.current[i] = mesh;
          }}
          geometry={flameGeometry}
          position={[flame.x, flame.y, flame.z]}
          scale={flame.scale}
        >
          <meshBasicMaterial color="#FFD36B" />
        </mesh>
      ))}
    </group>
  );
}

/** Both themes' props; only the one for `sceneThemeId` (the theme the scene is showing) is visible. */
export function Props() {
  const sceneThemeId = useSceneThemeStore((s) => s.sceneThemeId);
  return (
    <>
      <ThemeProps theme="spooky-dark" active={sceneThemeId === 'spooky-dark'} />
      <ThemeProps theme="bath-light" active={sceneThemeId === 'bath-light'} />
    </>
  );
}
