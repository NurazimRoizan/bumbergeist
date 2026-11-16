import { describe, expect, it } from 'vitest';
import { BOARD_HALF_EXTENT } from '../boardLayout';
import {
  FRAME_INNER,
  FRAME_MAX_OUTER,
  FRAME_OUTER,
  FRAME_TOP,
  frameBars,
  frameCorners,
  POST_SIZE,
  fencePickets,
  frameStrips,
} from './frameGeometry';

const extents = (box: { position: readonly number[]; size: readonly number[] }) => ({
  minX: box.position[0] - box.size[0] / 2,
  maxX: box.position[0] + box.size[0] / 2,
  minZ: box.position[2] - box.size[2] / 2,
  maxZ: box.position[2] + box.size[2] / 2,
});

describe('frame layout', () => {
  it('stays outside the playable board', () => {
    expect(FRAME_INNER).toBeGreaterThan(BOARD_HALF_EXTENT);
    for (const bar of frameBars()) {
      const e = extents(bar);
      const overlapsBoard = e.minX < BOARD_HALF_EXTENT && e.maxX > -BOARD_HALF_EXTENT && e.minZ < BOARD_HALF_EXTENT && e.maxZ > -BOARD_HALF_EXTENT;
      expect(overlapsBoard).toBe(false);
    }
  });

  it('stays inside the camera fit margin', () => {
    expect(FRAME_OUTER).toBeLessThanOrEqual(FRAME_MAX_OUTER);
    for (const bar of frameBars()) {
      const e = extents(bar);
      expect(Math.max(Math.abs(e.minX), Math.abs(e.maxX), Math.abs(e.minZ), Math.abs(e.maxZ))).toBeLessThanOrEqual(FRAME_MAX_OUTER + 1e-9);
    }
  });

  it('closes the ring: four bars, the pair on each axis mirrored', () => {
    const bars = frameBars();
    expect(bars).toHaveLength(4);
    expect(bars[0].position[2]).toBe(-bars[1].position[2]);
    expect(bars[2].position[0]).toBe(-bars[3].position[0]);
  });

  it('puts four corner pieces on the corners of the frame', () => {
    const corners = frameCorners();
    expect(corners).toHaveLength(4);
    for (const [x, y, z] of corners) {
      expect(Math.abs(x)).toBeCloseTo(Math.abs(z));
      expect(y).toBe(FRAME_TOP);
      expect(Math.abs(x)).toBeGreaterThan(BOARD_HALF_EXTENT);
    }
  });

  it('gives each bar a stitch strip that fits inside it', () => {
    const bars = frameBars();
    frameStrips().forEach((strip, i) => {
      const s = extents(strip);
      const b = extents(bars[i]);
      expect(s.minX).toBeGreaterThanOrEqual(b.minX);
      expect(s.maxX).toBeLessThanOrEqual(b.maxX);
      expect(s.minZ).toBeGreaterThanOrEqual(b.minZ);
      expect(s.maxZ).toBeLessThanOrEqual(b.maxZ);
    });
  });
});

describe('fence pickets', () => {
  const pickets = fencePickets();

  it('stand on the frame, never on the board and never outside the camera margin', () => {
    for (const p of pickets) {
      expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThanOrEqual(FRAME_MAX_OUTER);
      expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeGreaterThan(BOARD_HALF_EXTENT);
    }
  });

  it('have the same count on each of the four sides, and few enough for one instanced draw', () => {
    expect(pickets.length % 4).toBe(0);
    expect(pickets.length).toBeGreaterThan(40);
    expect(pickets.length).toBeLessThan(200);
  });

  it('leave the corners to the posts', () => {
    const cornerLimit = FRAME_INNER + POST_SIZE / 2 - 0.01;
    for (const p of pickets) {
      const along = p.rotationY === 0 ? p.x : p.z;
      expect(Math.abs(along)).toBeLessThan(cornerLimit);
    }
  });
});