import { describe, expect, it } from 'vitest';
import {
  GROW_MS,
  GROW_START_MS,
  MIDPOINT_MS,
  MIN_POP_SCALE,
  SHRINK_MS,
  STAGE_MS,
  STAGE_START_MS,
  TOTAL_MS,
  easeInOutSine,
  easeOutBack,
  phaseProgress,
  transitionFrame,
} from './transitionPlan';

describe('transition timing', () => {
  it('is one 450 ms switch whose parts all end together', () => {
    expect(TOTAL_MS).toBe(450);
    expect(STAGE_START_MS + STAGE_MS).toBe(TOTAL_MS);
    expect(GROW_START_MS + GROW_MS).toBe(TOTAL_MS);
  });

  it('flips the scene theme exactly when the creatures have finished shrinking', () => {
    expect(MIDPOINT_MS).toBe(SHRINK_MS);
  });
});

describe('phaseProgress', () => {
  it('runs from 0 to 1 inside its window and stays there', () => {
    expect(phaseProgress(0, 100, 200)).toBe(0);
    expect(phaseProgress(100, 100, 200)).toBe(0);
    expect(phaseProgress(200, 100, 200)).toBeCloseTo(0.5);
    expect(phaseProgress(300, 100, 200)).toBe(1);
    expect(phaseProgress(999, 100, 200)).toBe(1);
  });

  it('treats a zero duration as a step', () => {
    expect(phaseProgress(99, 100, 0)).toBe(0);
    expect(phaseProgress(100, 100, 0)).toBe(1);
  });
});

describe('easing', () => {
  it('starts at 0 and ends at 1', () => {
    for (const ease of [easeInOutSine, easeOutBack]) {
      expect(ease(0)).toBeCloseTo(0);
      expect(ease(1)).toBeCloseTo(1);
    }
  });

  it('overshoots a little on the way in (outBack) but never on the sine', () => {
    expect(Math.max(...Array.from({ length: 101 }, (_, i) => easeOutBack(i / 100)))).toBeGreaterThan(1);
    expect(Math.max(...Array.from({ length: 101 }, (_, i) => easeInOutSine(i / 100)))).toBeLessThanOrEqual(1);
  });
});

describe('transitionFrame', () => {
  it('starts at rest: old props full size, new ones hidden, lights not moved, particles on', () => {
    const f = transitionFrame(0);
    expect(f.stage).toBeCloseTo(0);
    expect(f.outgoing).toBe(1);
    expect(f.incoming).toBe(MIN_POP_SCALE);
    expect(f.particles).toBe(1);
    expect(f.grow).toBe(false);
    expect(f.done).toBe(false);
  });

  it('has squashed the old props and faded the old particles by the midpoint', () => {
    const f = transitionFrame(MIDPOINT_MS);
    expect(f.outgoing).toBe(MIN_POP_SCALE);
    expect(f.particles).toBeCloseTo(0);
    expect(f.incoming).toBe(MIN_POP_SCALE);
  });

  it('brings the new props up after the midpoint, never below the minimum scale', () => {
    expect(transitionFrame(MIDPOINT_MS + 100).incoming).toBeGreaterThan(0.3);
    for (let ms = 0; ms <= TOTAL_MS; ms += 5) {
      const f = transitionFrame(ms);
      expect(f.outgoing).toBeGreaterThanOrEqual(MIN_POP_SCALE);
      expect(f.incoming).toBeGreaterThanOrEqual(MIN_POP_SCALE);
    }
  });

  it('starts the grow at 260 ms and ends everything at 450 ms', () => {
    expect(transitionFrame(GROW_START_MS - 1).grow).toBe(false);
    expect(transitionFrame(GROW_START_MS).grow).toBe(true);
    const end = transitionFrame(TOTAL_MS);
    expect(end.done).toBe(true);
    expect(end.stage).toBeCloseTo(1);
    expect(end.incoming).toBeCloseTo(1);
    expect(end.particles).toBeCloseTo(1);
  });

  it('moves the stage monotonically', () => {
    let last = 0;
    for (let ms = 0; ms <= TOTAL_MS; ms += 5) {
      const { stage } = transitionFrame(ms);
      expect(stage).toBeGreaterThanOrEqual(last - 1e-12);
      last = stage;
    }
  });

  it('keeps the particles between 0 and 1', () => {
    for (let ms = 0; ms <= TOTAL_MS; ms += 5) {
      const { particles } = transitionFrame(ms);
      expect(particles).toBeGreaterThanOrEqual(0);
      expect(particles).toBeLessThanOrEqual(1);
    }
  });
});
