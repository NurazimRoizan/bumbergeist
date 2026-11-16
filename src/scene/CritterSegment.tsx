import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { memo, useCallback, useMemo, useRef } from 'react';
import type { Group, Sprite } from 'three';
import type { Badge, CellView } from '../store/viewModel';
import { COLORS } from '../ui/tokens';
import { BADGE_ASPECT, getBadgeTexture } from './badgeTextures';
import { cellToWorld } from './boardLayout';
import { getCritterAssets } from './critters/assetCache';
import { buildCritterAssets } from './critters/critterAssets';
import { CritterJoint, CritterModel } from './critters/CritterModel';
import { BADGE_CENTER_Y } from './critters/critterSpec';
import { useSceneThemeStore } from './sceneThemeStore';
import { useSceneRegistry } from './sceneRegistry';

const BODY_SIZE = 0.86;
const BODY_HEIGHT = 0.3;
const HEAD_SIZE = 0.9;
const HEAD_HEIGHT = 0.4;
const JOINT_WIDTH = 0.5;
const JOINT_HEIGHT = 0.22;
const BADGE_HEIGHT = 0.4;

/** Read at use time, never cached, so a theme switch is picked up on the next render. */
const speciesColors = (species: 'PLAYER' | 'ENEMY'): { head: string; body: string } =>
  species === 'PLAYER'
    ? { head: COLORS.player, body: COLORS.playerBody }
    : { head: COLORS.enemy, body: COLORS.enemyBody };

/**
 * Two eyes side by side on top of the head, nearer the camera. The Enemy gets
 * angry slanted brows; sleepy eyes are flattened with no pupils.
 */
function Eyes({ angry, sleepy }: { angry: boolean; sleepy: boolean }) {
  const y = HEAD_HEIGHT + 0.01;
  return (
    <group position={[0, y, 0.1]}>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.2, 0, 0]}>
          <mesh scale={[1, sleepy ? 0.2 : 1, 1]}>
            <sphereGeometry args={[0.14, 16, 12]} />
            <meshStandardMaterial color={COLORS.surface} />
          </mesh>
          {!sleepy && (
            <mesh position={[0, 0.06, 0.07]}>
              <sphereGeometry args={[0.07, 12, 10]} />
              <meshStandardMaterial color={COLORS.ink} />
            </mesh>
          )}
          {angry && (
            <mesh position={[0, 0.16, -0.14]} rotation={[0, side * 0.5, 0]}>
              <boxGeometry args={[0.22, 0.05, 0.06]} />
              <meshStandardMaterial color={COLORS.ink} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

/**
 * Placeholder badge floating above a head: a camera-facing sprite drawn on a
 * 2D canvas. LOCKED pulses by mutating the sprite scale each frame (a ref
 * mutation only; no React state is touched inside useFrame).
 */
function StatusBadge({ badge, y }: { badge: Badge; y: number }) {
  const ref = useRef<Sprite>(null);
  const texture = useMemo(() => getBadgeTexture(badge), [badge]);
  const baseWidth = BADGE_HEIGHT * BADGE_ASPECT;

  useFrame(({ clock }) => {
    const sprite = ref.current;
    if (!sprite) return;
    const pulse = badge === 'LOCKED' ? 1 + 0.15 * Math.sin(clock.elapsedTime * 9) : 1;
    sprite.scale.set(baseWidth * pulse, BADGE_HEIGHT * pulse, 1);
  });

  return (
    <sprite ref={ref} position={[0, y, 0]} renderOrder={10}>
      <spriteMaterial map={texture} transparent depthTest={false} />
    </sprite>
  );
}

interface CritterSegmentProps {
  view: CellView;
}

/**
 * One board cell's creature part. A group exists for every cell (hidden when
 * empty) so the registry always holds a stable object per cell for animations.
 * The group's position is a per-cell constant; animejs will mutate its
 * scale/position imperatively, so nothing animated is bound to React state.
 */
function CritterSegmentImpl({ view }: CritterSegmentProps) {
  const registry = useSceneRegistry();
  const position = useMemo(() => cellToWorld(view.index), [view.index]);
  const setRef = useCallback(
    (group: Group | null) => registry?.registerSegment(view.index, group),
    [registry, view.index],
  );

  const occupied = view.kind !== 'EMPTY' && view.species !== null;

  // Joint toward the next body segment, only when it is grid-adjacent.
  const joint = useMemo(() => {
    if (view.jointNext === null) return null;
    const [x, , z] = position;
    const [nx, , nz] = cellToWorld(view.jointNext);
    const dx = nx - x;
    const dz = nz - z;
    const horizontal = Math.abs(dx) > Math.abs(dz);
    return {
      dx,
      dz,
      offset: [dx / 2, JOINT_HEIGHT / 2, dz / 2] as const,
      args: (horizontal ? [1, JOINT_HEIGHT, JOINT_WIDTH] : [JOINT_WIDTH, JOINT_HEIGHT, 1]) as [
        number,
        number,
        number,
      ],
    };
  }, [view.jointNext, position]);

  return (
    <group ref={setRef} position={position} visible={occupied}>
      {occupied && view.species !== null && <SegmentBody view={view} species={view.species} joint={joint} />}
    </group>
  );
}

interface JointShape {
  /** Direction to the next segment, in cells. */
  readonly dx: number;
  readonly dz: number;
  readonly offset: readonly [number, number, number];
  readonly args: [number, number, number];
}

/**
 * The parts of an occupied cell. Two levels, on purpose:
 *  - the segment group (above) belongs to the effect runner (cues: wobble, bump, slide, pop...);
 *  - the visual root (here) holds the model and belongs to idle and theme-swap animations.
 * The joint and the badge sit outside the visual root, so an idle sway never detaches them.
 * Only occupied cells mount this, so only they subscribe to the theme id: a switch re-renders the few
 * creature cells, not all 64 board cells.
 */
function SegmentBody({ view, species, joint }: { view: CellView; species: 'PLAYER' | 'ENEMY'; joint: JointShape | null }) {
  const sceneThemeId = useSceneThemeStore((s) => s.sceneThemeId); // a switch re-renders only the occupied cells
  const registry = useSceneRegistry();
  const setVisualRoot = useCallback(
    (group: Group | null) => registry?.registerVisualRoot(view.index, group),
    [registry, view.index],
  );
  const isHead = view.kind === 'HEAD';
  const model = getCritterAssets(sceneThemeId, species, isHead ? 'mother' : 'little', buildCritterAssets).model;
  const colors = speciesColors(species);
  const size = isHead ? HEAD_SIZE : BODY_SIZE;
  const height = isHead ? HEAD_HEIGHT : BODY_HEIGHT;

  return (
    <>
      <group ref={setVisualRoot}>
        {model ? (
          <CritterModel model={model} sleepy={isHead && view.badge === 'SLEEPING'} locked={isHead && view.badge === 'LOCKED'} />
        ) : (
          // Placeholder boxes for characters that have no built model yet.
          <>
            <RoundedBox args={[size, height, size]} radius={0.12} smoothness={3} position={[0, height / 2, 0]} castShadow>
              <meshStandardMaterial color={isHead ? colors.head : colors.body} roughness={0.55} />
            </RoundedBox>
            {isHead && <Eyes angry={species === 'ENEMY'} sleepy={view.badge === 'SLEEPING'} />}
          </>
        )}
      </group>
      {joint &&
        (model ? (
          <CritterJoint model={model} dx={joint.dx} dz={joint.dz} />
        ) : (
          <mesh position={[joint.offset[0], joint.offset[1], joint.offset[2]]} castShadow>
            <boxGeometry args={joint.args} />
            <meshStandardMaterial color={colors.body} roughness={0.55} />
          </mesh>
        ))}
      {isHead && view.badge && <StatusBadge badge={view.badge} y={model ? BADGE_CENTER_Y : HEAD_HEIGHT + 0.5} />}
    </>
  );
}
const sameView = (prev: CritterSegmentProps, next: CritterSegmentProps): boolean => {
  const a = prev.view;
  const b = next.view;
  return (
    a.index === b.index &&
    a.kind === b.kind &&
    a.species === b.species &&
    a.critterId === b.critterId &&
    a.jointNext === b.jointNext &&
    a.badge === b.badge
  );
};

export const CritterSegment = memo(CritterSegmentImpl, sameView);
