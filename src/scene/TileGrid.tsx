import { RoundedBox } from '@react-three/drei';
import { animate } from 'animejs';
import type { JSAnimation } from 'animejs';
import { memo, useEffect, useRef } from 'react';
import type { Mesh, MeshStandardMaterial } from 'three';
import { BONK_RANGE, torusDistance } from '../core';
import { useEditorStore } from '../store/editorStore';
import { useThemeStore } from '../store/themeStore';
import { useGameStore } from '../store/useGameStore';
import { COLORS } from '../ui/tokens';
import { cellToWorld } from './boardLayout';

const TILE_SIZE = 0.94;
const TILE_THICKNESS = 0.2;
const INDICES = Array.from({ length: 64 }, (_, i) => i);
/** A touch or click that moved more than this many pixels is a drag, not a tap. */
const TAP_MAX_MOVE_PX = 10;
const NO_ROOM_MESSAGE = 'Not enough room there!';

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * In the Custom Sandbox, before the first turn, the tiles within Bonk reach of the edit
 * target's head are tinted in its color, so the player can see where it could hit from.
 * Returns the head cell and species to tint around, or null when there is nothing to show.
 */
const reachSource = (): { head: number; species: 'PLAYER' | 'ENEMY' } | null => {
  const { opponentId, sim, editTarget } = useGameStore.getState();
  if (opponentId !== 'CUSTOM' || sim.turnNumber !== 0) return null;
  const head = sim.critters[editTarget === 'PLAYER' ? 'P-0' : 'E-0']?.bodyCells[0];
  return head === undefined ? null : { head, species: editTarget };
};

/**
 * The 64 floor tiles. In the Custom Sandbox, before the match starts, tapping a tile
 * makes it the edit target's start cell (the store ignores the tap everywhere else).
 * Tile colors change through material refs outside React's render path, and the tap
 * handler reads the store on demand, so the tiles never re-render.
 */
function TileGridImpl() {
  const materials = useRef<(MeshStandardMaterial | null)[]>([]);
  const tiles = useRef<(Mesh | null)[]>([]);
  const running = useRef<JSAnimation[]>([]);

  // Tap feedback is animated on the mesh itself (never through React props), so re-renders can't snap it back.
  const feedback = (index: number, accepted: boolean): void => {
    const mesh = tiles.current[index];
    if (!mesh || prefersReducedMotion()) return;
    if (accepted) {
      running.current.push(animate(mesh.scale, { x: [1, 1.14, 1], z: [1, 1.14, 1], duration: 240, ease: 'outQuad' }));
      return;
    }
    const baseX = cellToWorld(index)[0];
    running.current.push(
      animate(mesh.position, { x: [baseX, baseX - 0.09, baseX + 0.09, baseX - 0.05, baseX], duration: 260, ease: 'outQuad' }),
    );
  };

  /** A tile tap in the sandbox: place the start cell, or explain why it did not fit. Elsewhere it is ignored. */
  const onTileTap = (index: number): void => {
    const store = useGameStore.getState();
    const inSandbox = store.opponentId === 'CUSTOM' && store.sim.turnNumber === 0;
    const placed = store.placeStart(index);
    if (!inSandbox) return;
    feedback(index, placed);
    if (!placed) useEditorStore.getState().showNotice(NO_ROOM_MESSAGE);
  };

  useEffect(() => {
    const animations = running.current;
    return () => animations.forEach((a) => a.pause());
  }, []);

  useEffect(() => {
    let lastKey = '';
    const paint = (): void => {
      const source = reachSource();
      const key = `${useThemeStore.getState().themeId}|${source === null ? '' : `${source.species}:${source.head}`}`;
      if (key === lastKey) return;
      lastKey = key;
      const tint = source?.species === 'ENEMY' ? COLORS.reachEnemy : COLORS.reachPlayer;
      materials.current.forEach((material, index) => {
        if (!material) return;
        const inReach = source !== null && torusDistance(source.head, index) <= BONK_RANGE;
        material.color.set(inReach ? tint : COLORS.tile);
      });
    };
    paint();
    // A theme change repaints too (the key includes the theme id), outside React's render path.
    const unsubscribeGame = useGameStore.subscribe(paint);
    const unsubscribeTheme = useThemeStore.subscribe(paint);
    return () => {
      unsubscribeGame();
      unsubscribeTheme();
    };
  }, []);

  return (
    <group>
      {INDICES.map((index) => {
        const [x, , z] = cellToWorld(index);
        return (
          <RoundedBox
            key={index}
            args={[TILE_SIZE, TILE_THICKNESS, TILE_SIZE]}
            radius={0.05}
            smoothness={3}
            position={[x, -TILE_THICKNESS / 2, z]}
            receiveShadow
            ref={(mesh: Mesh | null) => {
              tiles.current[index] = mesh;
            }}
            onClick={(event) => {
              event.stopPropagation();
              if (event.delta > TAP_MAX_MOVE_PX) return; // a drag, not a tap
              onTileTap(index);
            }}
          >
            <meshStandardMaterial
              ref={(material: MeshStandardMaterial | null) => {
                materials.current[index] = material;
              }}
              color={COLORS.tile}
              roughness={0.8}
              metalness={0}
            />
          </RoundedBox>
        );
      })}
    </group>
  );
}

export const TileGrid = memo(TileGridImpl);
