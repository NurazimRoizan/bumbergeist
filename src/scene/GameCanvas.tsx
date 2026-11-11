import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { SampleTile } from './SampleTile';

export function GameCanvas() {
  return (
    <Canvas
      shadows
      camera={{ position: [4, 4, 4], fov: 45 }}
      style={{ width: '100%', height: '100%' }}
    >
      <ambientLight intensity={0.6} />
      <directionalLight
        position={[6, 8, 4]}
        intensity={1.2}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <OrbitControls makeDefault />
      <SampleTile />
    </Canvas>
  );
}
