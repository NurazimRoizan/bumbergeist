import { ConeGeometry, SphereGeometry, TorusGeometry } from 'three';
import type { BufferGeometry } from 'three';
import type { CritterRole } from '../critterSpec';
import type { CritterLook } from '../critterLook';
import type { CritterParts, FaceSpec } from '../modelTypes';
import { buildRipple } from './joints';
import { mergeParts, place, withHex } from './shared';

/** A flattened sphere with the given radii, centred where asked. */
const blob = (radii: readonly [number, number, number], at: readonly [number, number, number], seg = 24) =>
  place(new SphereGeometry(1, seg, Math.round(seg * 0.7)), { x: at[0], y: at[1], z: at[2], sx: radii[0], sy: radii[1], sz: radii[2] });

/**
 * A glossy rubber duck: round body, a head set forward and up, orange beak. The mama has a flower bonnet and a tail;
 * the duckling has the same silhouette with a bigger head and eyes, and nothing else.
 */
export const buildDuck = (role: CritterRole, look: CritterLook): CritterParts => {
  const mother = role === 'mother';
  // Body and head centres, and the head radius.
  const body = mother ? blob([0.42, 0.3, 0.38], [0, 0.3, -0.05], 20) : blob([0.27, 0.17, 0.24], [0, 0.17, -0.02], 14);
  const headR = mother ? 0.27 : 0.15;
  const head = mother ? ([0, 0.69, 0.08] as const) : ([0, 0.3, 0.05] as const);
  const shell: BufferGeometry[] = [body, place(new SphereGeometry(headR, mother ? 24 : 14, mother ? 16 : 9), { x: head[0], y: head[1], z: head[2] })];
  if (mother) shell.push(place(new ConeGeometry(0.08, 0.16, 12), { y: 0.4, z: -0.37, rx: -1.1 }));

  // Eyes sit high on the head so the downward-looking camera sees them.
  const eyeX = mother ? 0.1 : 0.06;
  const eyeDy = mother ? 0.1 : 0.05;
  const eyeDz = Math.sqrt(Math.max(headR * headR - eyeX * eyeX - eyeDy * eyeDy, 0));
  const face: FaceSpec = {
    shape: 'oval',
    eye: { x: eyeX, y: head[1] + eyeDy, z: head[2] + eyeDz - 0.02 },
    size: mother ? { w: 0.04, h: 0.054, d: 0.03 } : { w: 0.032, h: 0.042, d: 0.025 },
    closedRadius: mother ? 0.05 : 0.036,
    tilt: 0,
    glowing: false,
  };

  const details: BufferGeometry[] = [];
  // Beak (two flattened halves) and cheeks.
  details.push(
    withHex(blob(mother ? [0.11, 0.045, 0.1] : [0.06, 0.025, 0.06], [0, head[1] - (mother ? 0.05 : 0.02), head[2] + headR * (mother ? 0.82 : 0.8)], mother ? 16 : 8), look.playerAccent),
    withHex(blob(mother ? [0.09, 0.03, 0.085] : [0.05, 0.018, 0.05], [0, head[1] - (mother ? 0.09 : 0.04), head[2] + headR * (mother ? 0.74 : 0.74)], mother ? 14 : 8), look.playerAccent),
  );
  for (const side of [-1, 1]) {
    const cx = side * (mother ? 0.19 : 0.11);
    const cy = head[1] - (mother ? 0.03 : 0.02);
    const dz = Math.sqrt(Math.max(headR * headR - cx * cx - (mother ? 0.03 : 0.02) ** 2, 0));
    details.push(withHex(place(new SphereGeometry(mother ? 0.045 : 0.03, 10, 8), { x: cx, y: cy, z: head[2] + dz - 0.01, sy: 0.7, sz: 0.3 }), look.playerAccent));
  }
  if (mother) {
    // Wings on the sides.
    for (const side of [-1, 1]) {
      details.push(withHex(blob([0.08, 0.17, 0.24], [side * 0.34, 0.33, -0.04], 14), look.playerBody));
    }
    // Flower bonnet: a brim ring around the top of the head with three blossoms.
    details.push(withHex(place(new TorusGeometry(0.2, 0.034, 8, 24), { y: 0.89, z: 0.09, rx: Math.PI / 2 - 0.15 }), look.playerAccent));
    const blossoms: readonly (readonly [number, string])[] = [
      [-0.15, look.enemy],
      [0, look.white],
      [0.15, look.enemyAccent],
    ];
    for (const [x, color] of blossoms) {
      details.push(withHex(place(new SphereGeometry(0.048, 10, 8), { x, y: x === 0 ? 0.985 : 0.945, z: 0.19 }), color));
    }
  } else {
    // A tiny wing nub on each side.
    for (const side of [-1, 1]) details.push(withHex(blob([0.04, 0.09, 0.12], [side * 0.24, 0.18, -0.02], 10), look.playerBody));
  }

  return {
    body: mergeParts(shell),
    details: mergeParts(details),
    glow: null,
    face,
    joint: buildRipple(look.water),
    bodyColor: look.player,
    bodyEmissive: 0.05,
    bodyRoughness: 0.3,
    clearcoat: 0.8,
    jointOpacity: 0.75,
  };
};