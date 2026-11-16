import { BoxGeometry, LatheGeometry, SphereGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { displaceAroundY, measure, mergeParts, profilePoints, triangleCount, withVertexColor } from './shared';

describe('geometry helpers', () => {
  it('turns [radius, height] pairs into lathe points', () => {
    const points = profilePoints([[0.2, 0], [0.4, 0.5]]);
    expect(points).toHaveLength(2);
    expect(points[1]?.x).toBeCloseTo(0.4);
    expect(points[1]?.y).toBeCloseTo(0.5);
    const lathe = new LatheGeometry(points, 12);
    expect(measure(lathe).height).toBeCloseTo(0.5);
  });

  it('measures a box', () => {
    const m = measure(new BoxGeometry(2, 3, 4));
    expect(m.width).toBeCloseTo(2);
    expect(m.height).toBeCloseTo(3);
    expect(m.depth).toBeCloseTo(4);
  });

  it('counts triangles of indexed and non-indexed geometry', () => {
    expect(triangleCount(new BoxGeometry(1, 1, 1))).toBe(12);
    expect(triangleCount(new BoxGeometry(1, 1, 1).toNonIndexed())).toBe(12);
  });

  it('displaces the radius into ridges without changing the height', () => {
    const sphere = new SphereGeometry(0.5, 32, 16);
    const before = measure(sphere);
    displaceAroundY(sphere, 8, 0.1);
    const after = measure(sphere);
    expect(after.height).toBeCloseTo(before.height, 5);
    expect(after.width).toBeGreaterThan(before.width); // ridges stick out up to +10 %
    expect(after.width).toBeLessThanOrEqual(before.width * 1.1 + 1e-6);
  });

  it('merges parts into one geometry with the summed triangle count', () => {
    const a = withVertexColor(new BoxGeometry(1, 1, 1), 1, 0, 0);
    const b = withVertexColor(new BoxGeometry(1, 1, 1), 0, 1, 0);
    const merged = mergeParts([a, b]);
    expect(triangleCount(merged)).toBe(triangleCount(a) + triangleCount(b));
    expect(merged.getAttribute('color')).toBeDefined();
  });

  it('refuses to merge parts with different attributes', () => {
    expect(() => mergeParts([withVertexColor(new BoxGeometry(1, 1, 1), 1, 0, 0), new BoxGeometry(1, 1, 1)])).toThrow();
  });
});