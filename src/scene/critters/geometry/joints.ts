import { CatmullRomCurve3, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { JOINT_HEIGHT } from '../critterSpec';
import { mergeParts, place, withHex } from './shared';

/**
 * Joints run along +x from the segment's centre (0) to the next segment's centre (1) and sit low, under both
 * silhouettes. The renderer rotates them about y toward the next cell, so one geometry serves all four directions.
 */

/** A wispy ghost tail: three puffs that taper toward the little one behind. */
export const buildWisp = (color: string): BufferGeometry =>
  mergeParts(
    [
      { x: 0.24, r: 0.095 },
      { x: 0.5, r: 0.075 },
      { x: 0.74, r: 0.052 },
    ].map(({ x, r }) => withHex(place(new SphereGeometry(r, 14, 10), { x, y: JOINT_HEIGHT * 0.9, sx: 1.5, sy: 0.75 }), color)),
  );

/** A curly green vine. */
export const buildVine = (color: string): BufferGeometry => {
  const points = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return new Vector3(t, JOINT_HEIGHT * 0.8 + Math.sin(t * Math.PI * 3) * 0.035, Math.cos(t * Math.PI * 3) * 0.05);
  });
  return withHex(new TubeGeometry(new CatmullRomCurve3(points), 28, 0.03, 6, false), color);
};