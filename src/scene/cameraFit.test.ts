import { describe, expect, it } from 'vitest';
import { boardFitsAtDistance, computeCameraDistance } from './cameraFit';
import { CRITTER_TOP_HEIGHT } from './critters/critterSpec';

const base = { aspect: 1.6, fovDeg: 40, tiltDeg: 35, halfExtent: 4, margin: 1 } as const;

describe('camera fit', () => {
  it('fits the board at the computed distance and not just inside it', () => {
    const d = computeCameraDistance(base);
    expect(boardFitsAtDistance(d * 1.001, base)).toBe(true);
    expect(boardFitsAtDistance(d * 0.9, base)).toBe(false);
  });

  it('backs the camera off for a taller top, so the badge above a tall mother stays in frame', () => {
    const low = computeCameraDistance({ ...base, topHeight: 0.5 });
    const tall = computeCameraDistance({ ...base, topHeight: CRITTER_TOP_HEIGHT });
    expect(tall).toBeGreaterThanOrEqual(low);
  });

  it('keeps the top corners of the tallest object on screen at that distance', () => {
    const options = { ...base, topHeight: CRITTER_TOP_HEIGHT };
    expect(boardFitsAtDistance(computeCameraDistance(options), options)).toBe(true);
  });

  it('also works on a tall portrait screen', () => {
    const options = { ...base, aspect: 0.46, topHeight: CRITTER_TOP_HEIGHT };
    expect(boardFitsAtDistance(computeCameraDistance(options) * 1.001, options)).toBe(true);
  });
});