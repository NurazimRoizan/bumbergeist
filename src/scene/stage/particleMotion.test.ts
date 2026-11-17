import { describe, expect, it } from 'vitest';
import { clearOfBoard, themeParticles } from './particleLayout';
import { LOOP_MS, bubbleScale, breathsPerLoop, particlePose } from './particleMotion';
import type { ParticlePose } from './particleMotion';

const pose = (): ParticlePose => ({ x: 0, y: 0, z: 0, scale: 0 });
const THEMES = ['spooky-dark', 'bath-light'] as const;

describe('bubbleScale', () => {
  it('starts and ends at zero, and is full in between', () => {
    expect(bubbleScale(0)).toBe(0);
    expect(bubbleScale(0.5)).toBe(1);
    expect(bubbleScale(1)).toBeCloseTo(0);
  });

  it('swells a little before it pops', () => {
    expect(bubbleScale(0.97)).toBeGreaterThan(1.1);
    expect(bubbleScale(0.999)).toBeLessThan(0.1);
  });
});

describe.each(THEMES)('particlePose (%s)', (theme) => {
  const particles = themeParticles(theme);

  it('repeats exactly after one loop (no seam)', () => {
    for (const p of particles) {
      const a = pose();
      const b = pose();
      particlePose(p, 0, a);
      particlePose(p, 1, b);
      expect(b.x).toBeCloseTo(a.x, 6);
      expect(b.y).toBeCloseTo(a.y, 6);
      expect(b.z).toBeCloseTo(a.z, 6);
      expect(b.scale).toBeCloseTo(a.scale, 6);
    }
  });

  it('stays in the volume and off the board at every moment of the loop', () => {
    const out = pose();
    for (const p of particles) {
      for (let step = 0; step < 48; step += 1) {
        particlePose(p, step / 48, out);
        expect(out.y).toBeGreaterThanOrEqual(1 - 0.13);
        expect(out.y).toBeLessThanOrEqual(4.5 + 0.13);
        expect(out.scale).toBeGreaterThanOrEqual(0);
        expect(out.scale).toBeLessThanOrEqual(1.3);
        expect(clearOfBoard(out.x, out.y, out.z, 0)).toBe(true);
      }
    }
  });

  it('never changes size faster than 3 times a second', () => {
    for (const p of particles) {
      const breaths = breathsPerLoop(p);
      expect(breaths / (LOOP_MS / 1000)).toBeLessThan(0.4);
    }
  });
});
