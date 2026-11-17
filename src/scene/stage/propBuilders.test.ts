import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import { triangleCount } from '../critters/geometry/shared';
import { buildProp, createFlameGeometry } from './propBuilders';
import { PROP_FOOTPRINTS } from './propsLayout';
import type { PropKind } from './sceneConfig';

const KINDS = Object.keys(PROP_FOOTPRINTS) as PropKind[];
/** Slack for bevels and rounding. */
const EPS = 0.01;

const halfExtents = (geometry: BufferGeometry): { x: number; z: number; top: number; bottom: number } => {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (box === null) throw new Error('no bounding box');
  return {
    x: Math.max(Math.abs(box.min.x), Math.abs(box.max.x)),
    z: Math.max(Math.abs(box.min.z), Math.abs(box.max.z)),
    top: box.max.y,
    bottom: box.min.y,
  };
};

describe.each(KINDS)('propBuilders (%s)', (kind) => {
  const parts = buildProp(kind);

  it('stays inside its footprint (the layout contract)', () => {
    const footprint = PROP_FOOTPRINTS[kind];
    for (const geometry of [parts.solid, parts.glow]) {
      if (geometry === null) continue;
      const e = halfExtents(geometry);
      expect(e.x).toBeLessThanOrEqual(footprint.hx + EPS);
      expect(e.z).toBeLessThanOrEqual(footprint.hz + EPS);
    }
  });

  it('stands on the floor and stays under 1,000 triangles', () => {
    expect(halfExtents(parts.solid).bottom).toBeGreaterThanOrEqual(-EPS);
    expect(halfExtents(parts.solid).bottom).toBeLessThanOrEqual(0.1);
    const triangles = triangleCount(parts.solid) + (parts.glow ? triangleCount(parts.glow) : 0);
    expect(triangles).toBeLessThan(1000);
  });

  it('has vertex colors on every part, so a theme can merge into one draw call', () => {
    expect(parts.solid.getAttribute('color')).toBeDefined();
    if (parts.glow) expect(parts.glow.getAttribute('color')).toBeDefined();
  });
});

describe('propBuilders flame', () => {
  it('only the candle jack has a flame, and the flame sits above the pumpkin', () => {
    for (const kind of KINDS) expect(buildProp(kind).flame === null).toBe(kind !== 'candleJack');
    const flame = buildProp('candleJack').flame;
    expect(flame?.y).toBeGreaterThan(0.4);
  });

  it('is small', () => {
    expect(triangleCount(createFlameGeometry())).toBeLessThan(200);
  });
});
