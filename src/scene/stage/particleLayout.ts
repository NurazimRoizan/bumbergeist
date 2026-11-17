import { seededRandom } from '../../ui/backdrop/backdropConfig';
import { BOARD_HALF_EXTENT } from '../boardLayout';
import { FRAME_OUTER } from './frameGeometry';
import type { ParticleKind, ParticleSpec, SceneThemeKey } from './sceneConfig';
import { SCENE_CONFIGS } from './sceneConfig';

/**
 * Where the ambient particles (fireflies, wisps, bubbles) live. Pure and seeded, so the same theme always gets the same
 * layout and the tests can pin it down (themed-scene-fx design section 5, requirement 4.4).
 *
 * Rules, all enforced by particleLayout.test.ts:
 * - x and z stay within `BOARD_HALF_EXTENT * 1.6` and y in `MIN_Y..MAX_Y` (never in the playable plane or below it);
 * - a particle never appears in front of the board on screen. The camera looks from the front, so a high particle
 *   projects onto the floor BEHIND it; `groundHit` computes where, and the layout keeps that spot off the board (and its
 *   frame) for every camera distance the game uses. Particles therefore live at the sides and above the back of the
 *   board, never between the camera and the tiles, critters or badges.
 */
export const PARTICLE_EXTENT = BOARD_HALF_EXTENT * 1.6;
export const MIN_Y = 1;
export const MAX_Y = 4.5;
/** Camera tilt and fov are fixed in GameCanvas; only the distance changes with the screen shape (about 11.8 to 28.7). */
export const CAMERA_TILT_DEG = 35;
export const CAMERA_DISTANCES: readonly number[] = [11, 13, 16, 20, 25, 30];
/** How far past the frame the projected floor spot must be. */
export const CLEARANCE = 0.3;

export interface Particle {
  readonly kind: ParticleKind;
  /** Resting position (for bubbles: where a rise starts). */
  readonly home: { readonly x: number; readonly y: number; readonly z: number };
  /** Size of the drift around `home`, in world units, on x and z. */
  readonly radius: number;
  /** How far the particle rises over one cycle (bubbles only; 0 for the others). */
  readonly rise: number;
  /** Cycles per 12 s clock loop: a whole number, so the loop is seamless. */
  readonly speed: number;
  /** Offset into the cycle, 0..1. */
  readonly phase: number;
  /** Breathing period in seconds for the glow (fireflies, wisps); 0 for bubbles. */
  readonly breathSeconds: number;
}

/** Where the line from the camera through (x, y, z) meets the floor (y = 0), for a camera `distance` away. */
export const groundHit = (x: number, y: number, z: number, distance: number): { x: number; z: number } => {
  const tilt = (CAMERA_TILT_DEG * Math.PI) / 180;
  const cameraY = distance * Math.cos(tilt);
  const cameraZ = distance * Math.sin(tilt);
  const s = cameraY / (cameraY - y);
  return { x: s * x, z: cameraZ + s * (z - cameraZ) };
};

/** Heights checked along a rise (the projected spot moves steadily, so a few samples catch any crossing of the board). */
const RISE_SAMPLES = 8;

/**
 * True when the particle projects clear of the board and frame at every camera distance, for its whole drift (`radius`)
 * and its whole rise (`rise`, bubbles only).
 */
export const clearOfBoard = (x: number, y: number, z: number, radius: number, rise = 0): boolean => {
  const limit = FRAME_OUTER + CLEARANCE;
  for (let k = 0; k <= RISE_SAMPLES; k += 1) {
    const height = y + (rise * k) / RISE_SAMPLES;
    for (const distance of CAMERA_DISTANCES) {
      // The worst case is the drift that moves the particle toward the board, so test the four corners of its drift box.
      for (const dx of [-radius, radius]) {
        for (const dz of [-radius, radius]) {
          const hit = groundHit(x + dx, height, z + dz, distance);
          if (Math.abs(hit.x) <= limit && Math.abs(hit.z) <= limit) return false;
        }
      }
    }
  }
  return true;
};
interface KindShape {
  /** Drift size range. */
  readonly radius: readonly [number, number];
  /** Rise per cycle range. */
  readonly rise: readonly [number, number];
  /** Whole cycles per 12 s loop. */
  readonly speeds: readonly number[];
  /** Breathing period range in seconds (0 = none). */
  readonly breath: readonly [number, number];
  /** Height range of `home` (so that home + rise stays under MAX_Y). */
  readonly y: readonly [number, number];
}

const SHAPES: Readonly<Record<ParticleKind, KindShape>> = {
  fireflies: { radius: [0.25, 0.5], rise: [0, 0], speeds: [1, 2], breath: [2.5, 5], y: [MIN_Y, 3.8] },
  wisps: { radius: [0.4, 0.6], rise: [0, 0], speeds: [1], breath: [3.5, 5], y: [1.4, 3.6] },
  bubbles: { radius: [0.1, 0.25], rise: [1.6, 2.6], speeds: [1, 2], breath: [0, 0], y: [MIN_Y, MAX_Y - 2.6] },
  sparkles: { radius: [0.12, 0.3], rise: [0, 0], speeds: [1], breath: [2.5, 4], y: [1.2, 4.2] },
};

const between = (random: () => number, min: number, max: number): number => min + random() * (max - min);

/** A stable number per theme and kind, so each layer has its own seed. */
const seedFor = (theme: SceneThemeKey, kind: ParticleKind, index: number): number => {
  let hash = 2166136261;
  for (const ch of `${theme}/${kind}/${index}`) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  return hash >>> 0;
};

const MAX_TRIES = 200;

/** Lays out one particle group. Deterministic for a given `seed`. */
export const particleLayout = (spec: ParticleSpec, seed: number): readonly Particle[] => {
  const shape = SHAPES[spec.kind];
  const random = seededRandom(seed);
  const out: Particle[] = [];
  for (let i = 0; i < spec.count; i += 1) {
    const radius = between(random, shape.radius[0], shape.radius[1]);
    const rise = between(random, shape.rise[0], shape.rise[1]);
    // Rejection sampling: keep drawing until the spot projects clear of the board. The accepted area is large (the sides
    // and the back), so this finishes in a few tries; the cap only guards against a broken configuration.
    let placed = false;
    for (let attempt = 0; attempt < MAX_TRIES && !placed; attempt += 1) {
      const x = between(random, -PARTICLE_EXTENT + radius, PARTICLE_EXTENT - radius);
      const z = between(random, -PARTICLE_EXTENT + radius, PARTICLE_EXTENT - radius);
      const y = between(random, shape.y[0], shape.y[1]);
      if (!clearOfBoard(x, y, z, radius, rise)) continue;
      out.push({
        kind: spec.kind,
        home: { x, y, z },
        radius,
        rise,
        speed: shape.speeds[Math.floor(random() * shape.speeds.length)],
        phase: random(),
        breathSeconds: shape.breath[1] === 0 ? 0 : between(random, shape.breath[0], shape.breath[1]),
      });
      placed = true;
    }
    if (!placed) throw new Error(`particleLayout: could not place ${spec.kind} #${i} clear of the board`);
  }
  return out;
};

/** All particles of a theme, one group per spec in the scene config, each with its own seed. */
export const themeParticles = (theme: SceneThemeKey): readonly Particle[] =>
  SCENE_CONFIGS[theme].particles.flatMap((spec, i) => particleLayout(spec, seedFor(theme, spec.kind, i)));
