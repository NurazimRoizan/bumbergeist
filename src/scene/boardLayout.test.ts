import { describe, expect, it } from 'vitest';
import { BOARD_HALF_EXTENT, cellToWorld } from './boardLayout';
import { boardFitsAtDistance, computeCameraDistance, type CameraFitOptions } from './cameraFit';

describe('cellToWorld', () => {
  it('puts index 0 at the top-left and 63 at the bottom-right', () => {
    expect(cellToWorld(0)).toEqual([-3.5, 0, -3.5]);
    expect(cellToWorld(7)).toEqual([3.5, 0, -3.5]);
    expect(cellToWorld(56)).toEqual([-3.5, 0, 3.5]);
    expect(cellToWorld(63)).toEqual([3.5, 0, 3.5]);
  });

  it('maps row to z and col to x for every cell, one unit apart', () => {
    for (let i = 0; i < 64; i++) {
      const [x, y, z] = cellToWorld(i);
      expect(y).toBe(0);
      expect(x).toBe((i % 8) - 3.5);
      expect(z).toBe(Math.floor(i / 8) - 3.5);
    }
  });

  it('gives all 64 cells distinct positions and spawn points the expected spots', () => {
    const keys = new Set(Array.from({ length: 64 }, (_, i) => cellToWorld(i).join(',')));
    expect(keys.size).toBe(64);
    expect(cellToWorld(8)).toEqual([-3.5, 0, -2.5]); // player spawn: row 1, col 0
    expect(cellToWorld(49)).toEqual([-2.5, 0, 2.5]); // enemy spawn: row 6, col 1
  });

  it('has a board half-extent of 4 units', () => {
    expect(BOARD_HALF_EXTENT).toBe(4);
  });
});

describe('computeCameraDistance', () => {
  const base: Omit<CameraFitOptions, 'aspect'> = { fovDeg: 40, tiltDeg: 35, halfExtent: 4.0 };

  it.each([0.5, 0.75, 1, 1.5, 2, 3])('fits the whole board at aspect %f, and is near-minimal', (aspect) => {
    const o = { ...base, aspect, margin: 1 };
    const d = computeCameraDistance(o);
    expect(boardFitsAtDistance(d, o)).toBe(true);
    expect(boardFitsAtDistance(d * 0.97, o)).toBe(false);
  });

  it('keeps the margin: the default result still fits when slightly closer', () => {
    const o = { ...base, aspect: 1.6 };
    const tight = computeCameraDistance({ ...o, margin: 1 });
    expect(computeCameraDistance(o)).toBeCloseTo(tight * 1.08, 5);
    expect(boardFitsAtDistance(tight * 1.04, o)).toBe(true);
  });

  it('needs more distance for narrow (portrait) screens than wide ones', () => {
    const portrait = computeCameraDistance({ ...base, aspect: 0.6 });
    const landscape = computeCameraDistance({ ...base, aspect: 2 });
    expect(portrait).toBeGreaterThan(landscape);
  });

  it('needs more distance for a larger board', () => {
    const small = computeCameraDistance({ ...base, aspect: 1, halfExtent: 3 });
    const large = computeCameraDistance({ ...base, aspect: 1, halfExtent: 5 });
    expect(large).toBeGreaterThan(small);
  });
});
