import { BufferGeometry, Color, Euler, Float32BufferAttribute, Matrix4, Quaternion, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Small, pure geometry helpers shared by the character factories. They need only `three`'s geometry classes
 * (no WebGL), so they run in the Vitest node environment.
 */

/** Points of a lathe profile from `[radius, height]` pairs, bottom to top. */
export const profilePoints = (pairs: readonly (readonly [number, number])[]): Vector2[] => pairs.map(([r, y]) => new Vector2(r, y));

/**
 * Displaces the radius of every vertex by `1 + depth * weight(y) * cos(lobes * angle)`, measured around the Y axis:
 * ridges on a pumpkin (weight 1), lobes on a ghost's hem (weight fading with height). Changes the geometry in place.
 */
export const displaceAroundY = <T extends BufferGeometry>(geometry: T, lobes: number, depth: number, weight: (y: number) => number = () => 1): T => {
  const position = geometry.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const angle = Math.atan2(v.z, v.x);
    const scale = 1 + depth * weight(v.y) * Math.cos(lobes * angle);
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

/** Scale, rotation (radians) and position to bake into a geometry. */
export interface Placement {
  readonly x?: number;
  readonly y?: number;
  readonly z?: number;
  readonly sx?: number;
  readonly sy?: number;
  readonly sz?: number;
  readonly rx?: number;
  readonly ry?: number;
  readonly rz?: number;
}

/** Bakes a placement into the geometry (scale, then rotate, then move) and returns it. */
export const place = <T extends BufferGeometry>(geometry: T, p: Placement): T => {
  const matrix = new Matrix4().compose(
    new Vector3(p.x ?? 0, p.y ?? 0, p.z ?? 0),
    new Quaternion().setFromEuler(new Euler(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0)),
    new Vector3(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1),
  );
  geometry.applyMatrix4(matrix);
  return geometry;
};

/** `withVertexColor` from a `#rrggbb` string. */
export const withHex = <T extends BufferGeometry>(geometry: T, hex: string): T => {
  const color = new Color(hex);
  return withVertexColor(geometry, color.r, color.g, color.b);
};

/**
 * Merges parts into one geometry (one draw call). Parts may be indexed or not and may carry UVs; they are
 * normalised to position + normal (+ color, which every part must have or none must) before merging.
 */
export const mergeParts = (parts: readonly BufferGeometry[]): BufferGeometry => {
  const normalised = parts.map((part) => {
    const flat = part.index ? part.toNonIndexed() : part.clone();
    flat.deleteAttribute('uv');
    return flat;
  });
  const merged = mergeGeometries(normalised);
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