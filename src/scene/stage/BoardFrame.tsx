import { RoundedBox } from '@react-three/drei';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { ExtrudeGeometry, Object3D, Shape } from 'three';
import type { Group, InstancedMesh } from 'three';
import { THEMES } from '../../ui/theme/themes';
import type { ThemeId } from '../../ui/theme/themes';
import { useSceneThemeStore } from '../sceneThemeStore';
import { registerThemeGroup } from './themeGroups';
import {
  FRAME_BOTTOM,
  FRAME_TOP,
  PICKET_HEIGHT,
  PICKET_THICKNESS,
  PICKET_WIDTH,
  POST_HEIGHT,
  POST_SIZE,
  fencePickets,
  frameBars,
  frameCorners,
} from './frameGeometry';

const BARS = frameBars();
const CORNERS = frameCorners();

/** One picket: a flat board with a pointed top, as a single shared geometry. */
const createPicketGeometry = (): ExtrudeGeometry => {
  const half = PICKET_WIDTH / 2;
  const shoulder = PICKET_HEIGHT - 0.07;
  const shape = new Shape();
  shape.moveTo(-half, 0);
  shape.lineTo(half, 0);
  shape.lineTo(half, shoulder);
  shape.lineTo(0, PICKET_HEIGHT);
  shape.lineTo(-half, shoulder);
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, { depth: PICKET_THICKNESS, bevelEnabled: false });
  geometry.translate(0, 0, -PICKET_THICKNESS / 2);
  return geometry;
};

const PICKETS = fencePickets();
const dummy = new Object3D();

/** Dark: an old, weathered toy fence: a low rail, a row of pointed pickets (one instanced draw) and a post on each corner. */
function FenceFrame({ visible }: { visible: boolean }) {
  const { color, accent } = THEMES['spooky-dark'].scene.frame;
  const pickets = useRef<InstancedMesh>(null);
  const group = useRef<Group>(null);
  // ThemeTransition squashes this group down and pops it up (by ref) when the theme changes.
  useEffect(() => (group.current ? registerThemeGroup('spooky-dark', group.current) : undefined), []);
  const geometry = useMemo(() => createPicketGeometry(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  // Static layout: written once, outside React's render path.
  useLayoutEffect(() => {
    const mesh = pickets.current;
    if (!mesh) return;
    PICKETS.forEach((p, i) => {
      dummy.position.set(p.x, FRAME_TOP, p.z);
      dummy.rotation.set(0, p.rotationY, 0);
      // A tiny, fixed lean per picket makes the fence look old without any randomness at run time.
      dummy.rotation.z = ((i * 37) % 7 - 3) * 0.012;
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group ref={group} visible={visible}>
      {BARS.map((bar, i) => (
        <mesh key={`rail${i}`} position={[...bar.position]} castShadow receiveShadow>
          <boxGeometry args={[...bar.size]} />
          <meshStandardMaterial color={color} roughness={0.95} metalness={0} />
        </mesh>
      ))}
      <instancedMesh ref={pickets} args={[geometry, undefined, PICKETS.length]} castShadow>
        <meshStandardMaterial color={accent} roughness={0.9} metalness={0} />
      </instancedMesh>
      {CORNERS.map((position, i) => (
        <group key={`post${i}`} position={[position[0], FRAME_BOTTOM, position[2]]}>
          <mesh position={[0, (POST_HEIGHT + (FRAME_TOP - FRAME_BOTTOM)) / 2 - 0.0, 0]} castShadow>
            <boxGeometry args={[POST_SIZE, POST_HEIGHT + (FRAME_TOP - FRAME_BOTTOM), POST_SIZE]} />
            <meshStandardMaterial color={color} roughness={0.95} metalness={0} />
          </mesh>
          <mesh position={[0, POST_HEIGHT + (FRAME_TOP - FRAME_BOTTOM) + 0.06, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[POST_SIZE * 0.72, 0.12, 4]} />
            <meshStandardMaterial color={accent} roughness={0.9} metalness={0} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
/** Light: a white tub rim with chrome-colored knobs on the corners. */
function TubRimFrame({ visible }: { visible: boolean }) {
  const { color, accent } = THEMES['bath-light'].scene.frame;
  const group = useRef<Group>(null);
  useEffect(() => (group.current ? registerThemeGroup('bath-light', group.current) : undefined), []);
  return (
    <group ref={group} visible={visible}>
      {BARS.map((bar, i) => (
        <RoundedBox key={`bar${i}`} args={[...bar.size]} radius={0.07} smoothness={2} position={[...bar.position]} castShadow receiveShadow>
          <meshPhysicalMaterial color={color} emissive={color} emissiveIntensity={0.45} roughness={0.25} metalness={0} clearcoat={1} clearcoatRoughness={0.15} />
        </RoundedBox>
      ))}
      {CORNERS.map((position, i) => (
        <mesh key={`knob${i}`} position={[...position]} castShadow>
          <sphereGeometry args={[0.15, 14, 10]} />
          <meshStandardMaterial color={accent} roughness={0.2} metalness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * The border around the 8x8 board. Both frames exist; only the one for `sceneThemeId` is visible, so a theme switch does not
 * build anything (the scale pop between them is added by ThemeTransition, task 6.2). It follows `sceneThemeId`, the
 * theme the scene is showing, never `themeStore.themeId`.
 */
export function BoardFrame() {
  const sceneThemeId: ThemeId = useSceneThemeStore((s) => s.sceneThemeId);
  return (
    <>
      <FenceFrame visible={sceneThemeId === 'spooky-dark'} />
      <TubRimFrame visible={sceneThemeId === 'bath-light'} />
    </>
  );
}
