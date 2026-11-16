import { CapsuleGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import type { BufferGeometry } from 'three';
import type { CritterRole } from '../critterSpec';
import type { CritterLook } from '../critterLook';
import type { CritterParts, FaceSpec } from '../modelTypes';
import { buildRocks } from './joints';
import { mergeParts, place, withHex } from './shared';

const blob = (radii: readonly [number, number, number], at: readonly [number, number, number], seg = 24) =>
  place(new SphereGeometry(1, seg, Math.round(seg * 0.7)), { x: at[0], y: at[1], z: at[2], sx: radii[0], sy: radii[1], sz: radii[2] });

/** Where the mama crab's eyes are (the white of the eye is a sphere of radius ), so her shield can enclose them. */
export const CRAB_MOTHER_EYE = { x: 0.14, y: 0.87, z: 0.03, r: 0.1 } as const;

/**
 * A wide, friendly crab with eyes on stalks. The mama has big raised claws, three legs a side and a shell flower on
 * her back; the baby has tiny claws and stubby stalks. The eyes stand tall so the downward-looking camera sees them.
 */
export const buildCrab = (role: CritterRole, look: CritterLook): CritterParts => {
  const mother = role === 'mother';
  const bodyCenter = mother ? ([0, 0.2, 0] as const) : ([0, 0.13, 0] as const);
  const body = blob(mother ? [0.38, 0.2, 0.32] : [0.24, 0.13, 0.2], bodyCenter, mother ? 22 : 16);

  const eyeX = mother ? CRAB_MOTHER_EYE.x : 0.09;
  const stalkTop = mother ? CRAB_MOTHER_EYE.y - 0.09 : 0.3;
  const stalkBottom = bodyCenter[1] + (mother ? 0.1 : 0.06);
  const eyeY = stalkTop + (mother ? 0.09 : 0.08);
  const eyeR = mother ? CRAB_MOTHER_EYE.r : 0.075;

  const face: FaceSpec = {
    shape: 'oval',
    eye: { x: eyeX, y: eyeY, z: 0.03 + eyeR - 0.02 },
    size: mother ? { w: 0.05, h: 0.056, d: 0.035 } : { w: 0.042, h: 0.048, d: 0.03 },
    closedRadius: mother ? 0.062 : 0.048,
    tilt: 0,
    glowing: false,
  };

  const details: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    // Eye stalk and the white of the eye (the pupil is the face, so it can close).
    details.push(
      withHex(
        place(new CylinderGeometry(mother ? 0.024 : 0.018, mother ? 0.03 : 0.022, stalkTop - stalkBottom, 8), {
          x: side * eyeX,
          y: (stalkTop + stalkBottom) / 2,
        }),
        look.enemyBody,
      ),
      withHex(place(new SphereGeometry(eyeR, 12, 8), { x: side * eyeX, y: eyeY, z: 0.03 }), look.white),
    );
    // Cheek.
    const cx = side * (mother ? 0.2 : 0.13);
    details.push(withHex(place(new SphereGeometry(mother ? 0.045 : 0.03, 10, 8), { x: cx, y: bodyCenter[1] + (mother ? 0.1 : 0.06), z: mother ? 0.2 : 0.13, sy: 0.6, sz: 0.4 }), look.enemyAccent));
  }
  // A small smile on the front-top of the shell, tilted up toward the camera.
  details.push(
    withHex(
      place(new TorusGeometry(mother ? 0.07 : 0.045, mother ? 0.014 : 0.011, 6, 14, Math.PI), {
        y: bodyCenter[1] + (mother ? 0.13 : 0.08),
        z: mother ? 0.22 : 0.14,
        rx: -0.7,
        rz: Math.PI,
      }),
      look.eye,
    ),
  );

  if (mother) {
    for (const side of [-1, 1]) {
      // Big raised claws: an arm up and out, and two pincers forming a V.
      details.push(withHex(place(new CapsuleGeometry(0.04, 0.26, 2, 8), { x: side * 0.335, y: 0.36, z: 0.07, rz: -side * 0.25 }), look.enemyBody));
      details.push(withHex(blob([0.07, 0.15, 0.06], [side * 0.31, 0.7, 0.07], 10), look.enemyBody));
      details.push(withHex(blob([0.055, 0.12, 0.05], [side * 0.4, 0.66, 0.07], 10), look.enemyBody));
      // Legs: three a side, angled out and down.
      for (const z of [-0.1, 0, 0.1]) {
        details.push(withHex(place(new CylinderGeometry(0.018, 0.018, 0.16, 5), { x: side * 0.33, y: 0.09, z, rz: side * 1.0 }), look.enemyBody));
      }
    }
    // Shell flower on her back.
    const flower: BufferGeometry[] = [withHex(new SphereGeometry(0.03, 8, 6), look.playerAccent)];
    for (let k = 0; k < 5; k++) {
      const angle = (k * 2 * Math.PI) / 5;
      flower.push(withHex(place(new SphereGeometry(0.036, 8, 6), { x: Math.cos(angle) * 0.055, y: Math.sin(angle) * 0.055 }), look.enemyAccent));
    }
    for (const part of flower) details.push(place(part, { y: 0.37, z: -0.18, rx: -0.8 }));
  } else {
    for (const side of [-1, 1]) {
      details.push(withHex(blob([0.05, 0.055, 0.05], [side * 0.235, 0.2, 0.06], 10), look.enemyBody));
      details.push(withHex(place(new CylinderGeometry(0.014, 0.014, 0.1, 6), { x: side * 0.2, y: 0.07, z: 0.03, rz: side * 1.0 }), look.enemyBody));
    }
  }

  return {
    body,
    details: mergeParts(details),
    glow: null,
    face,
    joint: buildRocks(look.rock, look.rockDark),
    bodyColor: look.enemy,
    bodyEmissive: 0,
    bodyRoughness: 0.45,
  };
};