import { RoundedBox } from '@react-three/drei';
import { memo, useEffect, useRef } from 'react';
import type { MeshStandardMaterial } from 'three';
import { BONK_RANGE, torusDistance } from '../core';
import { useGameStore } from '../store/useGameStore';
import { COLORS } from '../ui/tokens';
import { cellToWorld } from './boardLayout';

const TILE_SIZE = 0.94;
const TILE_THICKNESS = 0.2;
const INDICES = Array.from({ length: 64 }, (_, i) => i);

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

  useEffect(() => {
    let lastKey = '';
    const paint = (): void => {
      const source = reachSource();
      const key = source === null ? '' : `${source.species}:${source.head}`;
      if (key === lastKey) return;
      lastKey = key;
      const tint = source?.species === 'ENEMY' ? COLORS.reachEnemy : COLORS.reachPlayer;
      materials.current.forEach((material, index) => {
        if (!material) return;
        const inReach = source !== null && torusDistance(source.head, index) <= BONK_RANGE;
        material.color.set(inReach ? tint : COLORS.emptyTile);
      });
    };
    paint();
    return useGameStore.subscribe(paint);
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
            onClick={(event) => {
              event.stopPropagation();
              useGameStore.getState().placeStart(index);
            }}
          >
            <meshStandardMaterial
              ref={(material: MeshStandardMaterial | null) => {
                materials.current[index] = material;
              }}
              color={COLORS.emptyTile}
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