import { describe, expect, it } from 'vitest';
import { SCENE_CONFIGS } from './sceneConfig';
import type { SceneThemeKey } from './sceneConfig';
import { MAX_PARTICLES } from './sceneConfig';
import { CAMERA_DISTANCES, MAX_Y, MIN_Y, PARTICLE_EXTENT, clearOfBoard, groundHit, particleLayout, themeParticles } from './particleLayout';
import { FRAME_OUTER } from './frameGeometry';

const THEMES: readonly SceneThemeKey[] = ['spooky-dark', 'bath-light'];

describe('groundHit', () => {
  it('is the point itself when it is on the floor', () => {
    const hit = groundHit(2, 0, -1, 15);
    expect(hit.x).toBeCloseTo(2);
    expect(hit.z).toBeCloseTo(-1);
  });

  it('pushes a high point back (away from the camera) and outward', () => {
    const hit = groundHit(2, 3, 0, 15);
    expect(hit.z).toBeLessThan(0);
    expect(hit.x).toBeGreaterThan(2);
  });
});

describe('clearOfBoard', () => {
  it('rejects a spot right above the board center', () => {
    expect(clearOfBoard(0, 1.5, 0, 0.3)).toBe(false);
  });

  it('accepts a spot far to the side', () => {
    expect(clearOfBoard(6, 2, 0, 0.3)).toBe(true);
  });

  it('rejects a rise that crosses the board even when the start is clear', () => {
    expect(clearOfBoard(0, 1, 6, 0.1, 3.5)).toBe(false);
  });
});

describe.each(THEMES)('themeParticles (%s)', (theme) => {
  const particles = themeParticles(theme);

  it('matches the configured counts and the cap', () => {
    const expected = SCENE_CONFIGS[theme].particles.reduce((sum, p) => sum + p.count, 0);
    expect(particles.length).toBe(expected);
    expect(particles.length).toBeLessThanOrEqual(MAX_PARTICLES);
  });

  it('is deterministic', () => {
    expect(themeParticles(theme)).toEqual(particles);
  });

  it('stays inside the volume, above the playable plane', () => {
    for (const p of particles) {
      expect(Math.abs(p.home.x) + p.radius).toBeLessThanOrEqual(PARTICLE_EXTENT + 1e-9);
      expect(Math.abs(p.home.z) + p.radius).toBeLessThanOrEqual(PARTICLE_EXTENT + 1e-9);
      expect(p.home.y).toBeGreaterThanOrEqual(MIN_Y);
      expect(p.home.y + p.rise).toBeLessThanOrEqual(MAX_Y);
    }
  });

  it('never projects onto the board or frame, at any camera distance, drift or rise', () => {
    for (const p of particles) {
      expect(clearOfBoard(p.home.x, p.home.y, p.home.z, p.radius, p.rise)).toBe(true);
      for (const d of CAMERA_DISTANCES) {
        for (const k of [0, 0.5, 1]) {
          const hit = groundHit(p.home.x, p.home.y + p.rise * k, p.home.z, d);
          expect(Math.abs(hit.x) > FRAME_OUTER || Math.abs(hit.z) > FRAME_OUTER).toBe(true);
        }
      }
    }
  });

  it('keeps glow breathing slower than 0.4 Hz and cycles whole per loop', () => {
    for (const p of particles) {
      if (p.kind !== 'bubbles') expect(1 / p.breathSeconds).toBeLessThan(0.4);
      expect(Number.isInteger(p.speed)).toBe(true);
      expect(p.phase).toBeGreaterThanOrEqual(0);
      expect(p.phase).toBeLessThan(1);
    }
  });
});

describe('particleLayout', () => {
  const spec = SCENE_CONFIGS['spooky-dark'].particles[0];

  it('gives different layouts for different seeds and the same layout for the same seed', () => {
    expect(particleLayout(spec, 1)).toEqual(particleLayout(spec, 1));
    expect(particleLayout(spec, 1)).not.toEqual(particleLayout(spec, 2));
  });
});
