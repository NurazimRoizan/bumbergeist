import { RoundedBox } from '@react-three/drei';
import { memo } from 'react';
import { COLORS } from '../ui/tokens';
import { cellToWorld } from './boardLayout';

const TILE_SIZE = 0.94;
const TILE_THICKNESS = 0.2;
const INDICES = Array.from({ length: 64 }, (_, i) => i);

/** The 64 empty floor tiles. Static: nothing here depends on game state. */
function TileGridImpl() {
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
          >
            <meshStandardMaterial color={COLORS.emptyTile} roughness={0.8} metalness={0} />
          </RoundedBox>
        );
      })}
    </group>
  );
}

export const TileGrid = memo(TileGridImpl);
