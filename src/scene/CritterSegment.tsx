import { useFrame } from '@react-three/fiber';
import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import type { Color, Group, Material, Sprite } from 'three';
import type { Badge, CellView } from '../store/viewModel';
import { BADGE_ASPECT, getBadgeTexture } from './badgeTextures';
import { cellToWorld } from './boardLayout';
import { getCritterAssets } from './critters/assetCache';
import { buildCritterAssets } from './critters/critterAssets';
import { CritterJoint, CritterModel } from './critters/CritterModel';
import { BADGE_CENTER_Y, BADGE_HEIGHT } from './critters/critterSpec';
import { startIdle } from './critters/idle';
import { idlePlanFor } from './critters/idlePlan';
import type { ModelAssets } from './critters/modelTypes';
import type { ThemeId } from '../ui/theme/themes';
import { useSceneThemeStore } from './sceneThemeStore';
import { useSceneRegistry } from './sceneRegistry';

/**
 * Badge floating above a mother's head: a camera-facing sprite drawn on a 2D canvas (themed art, see
 * `badgeTextures.ts`). LOCKED pulses by mutating the sprite scale each frame (a ref mutation only; no React
 * state is touched inside useFrame). Its height comes from `critterSpec`, the same constants the camera uses.
 */
function StatusBadge({ badge, themeId }: { badge: Badge; themeId: ThemeId }) {
  const ref = useRef<Sprite>(null);
  const texture = useMemo(() => getBadgeTexture(badge, themeId), [badge, themeId]);
  const baseWidth = BADGE_HEIGHT * BADGE_ASPECT;

  useFrame(({ clock }) => {
    const sprite = ref.current;
    if (!sprite) return;
    const pulse = badge === 'LOCKED' ? 1 + 0.15 * Math.sin(clock.elapsedTime * 9) : 1;
    sprite.scale.set(baseWidth * pulse, BADGE_HEIGHT * pulse, 1);
  });

  return (
    <sprite ref={ref} position={[0, BADGE_CENTER_Y, 0]} renderOrder={10}>
      <spriteMaterial map={texture} transparent depthTest={false} />
    </sprite>
  );
}

const hasColor = (material: Material | undefined): material is Material & { color: Color } => material !== undefined && 'color' in material;

/** The unlit glowing materials of a model (the pumpkin's carved face) that the idle flicker dims. */
const glowTargetsOf = (model: ModelAssets): (Material & { color: Color })[] =>
  [model.glow?.material, model.face.spec.glowing ? model.face.material : undefined].filter(hasColor);

interface CritterSegmentProps {
  view: CellView;
  /** True when this creature's mother (the head) is asleep: the little ones close their eyes too. */
  familySleeping: boolean;
}

/**
 * One board cell's creature part. A group exists for every cell (hidden when
 * empty) so the registry always holds a stable object per cell for animations.
 * The group's position is a per-cell constant; animejs will mutate its
 * scale/position imperatively, so nothing animated is bound to React state.
 */
function CritterSegmentImpl({ view, familySleeping }: CritterSegmentProps) {
  const registry = useSceneRegistry();
  const position = useMemo(() => cellToWorld(view.index), [view.index]);
  const setRef = useCallback(
    (group: Group | null) => registry?.registerSegment(view.index, group),
    [registry, view.index],
  );

  const occupied = view.kind !== 'EMPTY' && view.species !== null;

  // Direction to the next body segment, only when it is grid-adjacent (the view model sets `jointNext` then).
  const jointDirection = useMemo(() => {
    if (view.jointNext === null) return null;
    const [x, , z] = position;
    const [nx, , nz] = cellToWorld(view.jointNext);
    return { dx: nx - x, dz: nz - z };
  }, [view.jointNext, position]);

  return (
    <group ref={setRef} position={position} visible={occupied}>
      {occupied && view.species !== null && (
        <SegmentBody view={view} species={view.species} jointDirection={jointDirection} familySleeping={familySleeping} />
      )}
    </group>
  );
}

interface SegmentBodyProps {
  view: CellView;
  species: 'PLAYER' | 'ENEMY';
  jointDirection: { readonly dx: number; readonly dz: number } | null;
  familySleeping: boolean;
}

/**
 * The parts of an occupied cell. Two levels, on purpose:
 *  - the segment group (above) belongs to the effect runner (cues: wobble, bump, slide, pop...);
 *  - the visual root (here) holds the model and belongs to idle and theme-swap animations.
 * The joint and the badge sit outside the visual root, so an idle sway never detaches them.
 * Only occupied cells mount this, so only they subscribe to the scene theme: a switch re-renders the few
 * creature cells, not all 64 board cells.
 */
function SegmentBody({ view, species, jointDirection, familySleeping }: SegmentBodyProps) {
  const sceneThemeId = useSceneThemeStore((s) => s.sceneThemeId);
  const registry = useSceneRegistry();
  const rootRef = useRef<Group | null>(null);
  const setVisualRoot = useCallback(
    (group: Group | null) => {
      rootRef.current = group;
      registry?.registerVisualRoot(view.index, group);
    },
    [registry, view.index],
  );
  const isHead = view.kind === 'HEAD';
  const model = getCritterAssets(sceneThemeId, species, isHead ? 'mother' : 'little', buildCritterAssets).model;

  // Idle loop on the visual root only (never the segment group, which the effect cues own). It restarts when the
  // character changes (theme, species, role) and stops when the cell empties (this component unmounts).
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !model) return undefined;
    const plan = idlePlanFor(sceneThemeId, species, isHead ? 'mother' : 'little', view.index);
    const handle = startIdle(root, plan, glowTargetsOf(model));
    return () => handle.stop();
  }, [model, sceneThemeId, species, isHead, view.index]);
  if (!model) return null; // every theme and species has a built model

  return (
    <>
      <group ref={setVisualRoot}>
        <CritterModel
          model={model}
          sleepy={familySleeping}
          locked={isHead && view.badge === 'LOCKED'}
          shielded={isHead && view.badge === 'SHIELDED'}
        />
      </group>
      {jointDirection && <CritterJoint model={model} dx={jointDirection.dx} dz={jointDirection.dz} />}
      {isHead && view.badge && <StatusBadge badge={view.badge} themeId={sceneThemeId} />}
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
    a.badge === b.badge &&
    prev.familySleeping === next.familySleeping
  );
};

export const CritterSegment = memo(CritterSegmentImpl, sameView);