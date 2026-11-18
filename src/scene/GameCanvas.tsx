import { Canvas, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { PerspectiveCamera } from 'three';
import { BoardScene } from './BoardScene';
import { BoardReadyProbe } from './BoardReadyProbe';
import { useScreenStore } from '../store/screenStore';
import { BOARD_HALF_EXTENT } from './boardLayout';
import { computeCameraDistance } from './cameraFit';
import { CRITTER_TOP_HEIGHT } from './critters/critterSpec';
import { SceneStatsProbe } from './stage/SceneStatsProbe';
import { ThemedStage } from './stage/ThemedStage';

const CAMERA_FOV_DEG = 40;
/** Degrees away from straight-down; gives the tiles a toy-block look. */
const CAMERA_TILT_DEG = 35;

/**
 * Fixed camera (no user orbit) that re-frames the whole board whenever the
 * canvas changes shape, e.g. iPad rotation.
 */
function CameraRig() {
  const get = useThree((s) => s.get);
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);

  useEffect(() => {
    const { camera } = get();
    if (!(camera instanceof PerspectiveCamera) || width === 0 || height === 0) return;
    const tilt = (CAMERA_TILT_DEG * Math.PI) / 180;
    const distance = computeCameraDistance({
      aspect: width / height,
      fovDeg: CAMERA_FOV_DEG,
      tiltDeg: CAMERA_TILT_DEG,
      halfExtent: BOARD_HALF_EXTENT,
      topHeight: CRITTER_TOP_HEIGHT, // the badge above the tallest mother, so it never leaves the frame
      margin: 1.05,
    });
    camera.fov = CAMERA_FOV_DEG;
    camera.position.set(0, distance * Math.cos(tilt), distance * Math.sin(tilt));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }, [get, width, height]);

  return null;
}

export function GameCanvas() {
  // Nothing is drawn while the home screen covers the game screen (R3F's own switch, set from the screen, never per frame).
  const covered = useScreenStore((s) => s.screen === 'home');
  return (
    <Canvas
      frameloop={covered ? 'never' : 'always'}
      shadows
      // At most 2 device pixels per CSS pixel: a 3x phone screen renders 4 times the pixels, not 9 (this is also R3F's default; stated so it stays true).
      dpr={[1, 2]}
      // Transparent canvas: the CSS ArenaBackdrop behind it is the sky (decision D12). No scene background is set.
      gl={{ alpha: true }}
      camera={{ fov: CAMERA_FOV_DEG, near: 0.1, far: 200, position: [0, 12, 8] }}
      style={{ width: '100%', height: '100%' }}
    >
      <ThemedStage />
      <BoardReadyProbe />
      {import.meta.env.DEV && <SceneStatsProbe />}
      <CameraRig />
      <BoardScene />
    </Canvas>
  );
}
