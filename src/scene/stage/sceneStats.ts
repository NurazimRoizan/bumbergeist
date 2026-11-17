import { InstancedMesh, Mesh, Sprite } from 'three';
import type { BufferGeometry, Object3D } from 'three';

/**
 * Counts what a scene draws, grouped by part, for the budgets in themed-scene-fx requirement 3.8 (60,000 triangles and 40
 * draw calls, critters excluded). Pure three.js objects, no renderer, so it is testable in the node environment and the dev
 * helper can call it on the live scene. A part is any group named `stats:<part>`; objects outside every part count as
 * `other`. Hidden objects (or objects under a hidden parent) are not counted, as the renderer skips them too.
 */
export const STATS_PREFIX = 'stats:';

export interface PartStats {
  /** Visible meshes, instanced meshes and sprites: one draw call each (a single material per mesh in this scene). */
  calls: number;
  triangles: number;
}

export type SceneStatsReport = Record<string, PartStats>;

const trianglesOf = (geometry: BufferGeometry): number => {
  const count = geometry.index ? geometry.index.count : geometry.getAttribute('position')?.count ?? 0;
  return count / 3;
};

/** The part an object belongs to: the nearest ancestor (or itself) named `stats:<part>`, else `other`. */
const partOf = (object: Object3D): string => {
  for (let node: Object3D | null = object; node !== null; node = node.parent) {
    if (node.name.startsWith(STATS_PREFIX)) return node.name.slice(STATS_PREFIX.length);
  }
  return 'other';
};

const isVisible = (object: Object3D): boolean => {
  for (let node: Object3D | null = object; node !== null; node = node.parent) if (!node.visible) return false;
  return true;
};

export const collectSceneStats = (root: Object3D): SceneStatsReport => {
  const report: SceneStatsReport = {};
  root.traverse((object) => {
    let triangles = 0;
    if (object instanceof InstancedMesh) triangles = trianglesOf(object.geometry) * object.count;
    else if (object instanceof Mesh) triangles = trianglesOf(object.geometry);
    else if (object instanceof Sprite) triangles = 2;
    else return;
    if (!isVisible(object)) return;
    const part = partOf(object);
    const entry = report[part] ?? { calls: 0, triangles: 0 };
    entry.calls += 1;
    entry.triangles += triangles;
    report[part] = entry;
  });
  return report;
};

/** The sum of every part except the ones in `exclude` (the budget is "excluding critters"). */
export const sumStats = (report: SceneStatsReport, exclude: readonly string[] = []): PartStats => {
  const total: PartStats = { calls: 0, triangles: 0 };
  for (const [part, stats] of Object.entries(report)) {
    if (exclude.includes(part)) continue;
    total.calls += stats.calls;
    total.triangles += stats.triangles;
  }
  return total;
};
