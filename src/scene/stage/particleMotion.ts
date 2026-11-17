import type { Particle } from './particleLayout';

/**
 * How a particle moves over one clock loop. Pure, so it is testable and the animation callback only copies numbers.
 * Every motion repeats exactly once per loop (whole cycles only), so the loop has no seam.
 */
export const LOOP_MS = 12000;

export interface ParticlePose {
  x: number;
  y: number;
  z: number;
  /** 0..1 multiplier of the instance size. */
  scale: number;
}

const TAU = Math.PI * 2;
/** Fireflies and wisps breathe 3 or 4 times per loop: a period of 4 or 3 s, so under 0.34 Hz (no flashing). */
const MIN_BREATHS = 3;
const MAX_BREATHS = 4;

/** How many glow breaths a particle makes per loop. */
export const breathsPerLoop = (p: Particle): number => {
  if (p.breathSeconds <= 0) return 0;
  return Math.min(MAX_BREATHS, Math.max(MIN_BREATHS, Math.round(LOOP_MS / 1000 / p.breathSeconds)));
};

/** Bubble size over one rise: grows in over the first tenth, then swells and pops to nothing over the last tenth. */
export const bubbleScale = (cycle: number): number => {
  if (cycle < 0.1) return cycle / 0.1;
  if (cycle > 0.9) {
    const u = (cycle - 0.9) / 0.1;
    return u < 0.7 ? 1 + 0.3 * (u / 0.7) : 1.3 * (1 - (u - 0.7) / 0.3);
  }
  return 1;
};

/**
 * Writes the pose of `p` at clock position `t` (0..1, one loop) into `out`.
 * Fireflies and wisps drift in a small closed loop and breathe in size; bubbles wobble sideways while they rise.
 */
export const particlePose = (p: Particle, t: number, out: ParticlePose): void => {
  const cycle = (((t * p.speed + p.phase) % 1) + 1) % 1;
  if (p.kind === 'bubbles') {
    out.x = p.home.x + p.radius * Math.sin(cycle * TAU * 2);
    out.y = p.home.y + p.rise * cycle;
    out.z = p.home.z + p.radius * Math.cos(cycle * TAU * 2);
    out.scale = bubbleScale(cycle);
    return;
  }
  out.x = p.home.x + p.radius * Math.sin(cycle * TAU);
  out.y = p.home.y + 0.12 * Math.sin(cycle * TAU * 2);
  out.z = p.home.z + p.radius * Math.cos(cycle * TAU);
  const breath = 0.5 + 0.5 * Math.sin((t * breathsPerLoop(p) + p.phase) * TAU);
  // Fireflies and wisps swell and shrink gently; sparkles twinkle: mostly tiny, with a bright moment each breath.
  out.scale = p.kind === 'sparkles' ? 0.1 + 0.9 * breath ** 3 : 0.55 + 0.45 * breath;
};
