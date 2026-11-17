import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { collectSceneStats } from './sceneStats';
import type { SceneStatsReport } from './sceneStats';

/** What the dev console (or a test script) can read: `window.__sceneStats.parts()` and `.renderer()`. */
export interface SceneStatsApi {
  /** Draw calls and triangles per named part of the live scene. */
  parts(): SceneStatsReport;
  /** What the renderer reported for its last frame (calls, triangles) and how many geometries and textures are alive. */
  renderer(): { calls: number; triangles: number; geometries: number; textures: number };
}

declare global {
  interface Window {
    __sceneStats?: SceneStatsApi;
  }
}

/**
 * DEV ONLY (mounted from GameCanvas under `import.meta.env.DEV`): exposes the scene's draw-call and triangle counts so the
 * budgets in themed-scene-fx requirement 3.8 can be checked. It renders nothing and reads on demand, so it costs nothing
 * per frame and is not part of the production build.
 */
export function SceneStatsProbe() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);

  useEffect(() => {
    window.__sceneStats = {
      parts: () => collectSceneStats(scene),
      renderer: () => ({
        calls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
      }),
    };
    return () => {
      delete window.__sceneStats;
    };
  }, [gl, scene]);

  return null;
}
