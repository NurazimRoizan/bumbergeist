import { BufferGeometry, Float32BufferAttribute, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Small, pure geometry helpers shared by the character factories. They need only `three`'s geometry classes
 * (no WebGL), so they run in the Vitest node environment.
 */

/** Points of a lathe profile from `[radius, height]` pairs, bottom to top. */
export const profilePoints = (pairs: readonly (readonly [number, number])[]): Vector2[] => pairs.map(([r, y]) => new Vector2(r, y));

/**
 * Displaces the radius of every vertex by `1 + depth * cos(lobes * angle)`, measured around the Y axis: ridges on a
 * pumpkin, lobes on a ghost's skirt. Changes the geometry in place and returns it.
 */
export const displaceAroundY = <T extends BufferGeometry>(geometry: T, lobes: number, depth: number): T => {
  const position = geometry.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const angle = Math.atan2(v.z, v.x);
    const scale = 1 + depth * Math.cos(lobes * angle);
    position.setXYZ(i, v.x * scale, v.y, v.z * scale);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
};

/** Paints the whole geometry one flat color (vertex colors), so several parts can share one material when merged. */
export const withVertexColor = <T extends BufferGeometry>(geometry: T, r: number, g: number, b: number): T => {
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
};

/** Merges parts into one geometry (one draw call). All parts must have the same attributes and indexing. */
export const mergeParts = (parts: readonly BufferGeometry[]): BufferGeometry => {
  const merged = mergeGeometries(parts.map((part) => part.clone()));
  if (merged === null) throw new Error('mergeParts: the parts have different attributes');
  return merged;
};

export interface Measure {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly minY: number;
  readonly maxY: number;
}

/** Bounding-box size of a geometry. */
export const measure = (geometry: BufferGeometry): Measure => {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (box === null) throw new Error('measure: geometry has no bounding box');
  return {
    width: box.max.x - box.min.x,
    height: box.max.y - box.min.y,
    depth: box.max.z - box.min.z,
    minY: box.min.y,
    maxY: box.max.y,
  };
};

/** Triangle count of a geometry, indexed or not. */
export const triangleCount = (geometry: BufferGeometry): number =>
  (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3;