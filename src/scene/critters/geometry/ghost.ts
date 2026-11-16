import { ConeGeometry, LatheGeometry, SphereGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { LITTLE_FOOTPRINT, MOTHER_FOOTPRINT } from '../critterSpec';
import type { CritterRole } from '../critterSpec';
import type { CritterLook } from '../critterLook';
import type { CritterParts, FaceSpec } from '../modelTypes';
import { buildWisp } from './joints';
import { displaceAroundY, mergeParts, place, profilePoints, withHex } from './shared';

/** Ghost outline as [radius fraction, height fraction]: a rounded dome that narrows toward the top. */
const PROFILE: readonly (readonly [number, number])[] = [
  [0.96, 0.02],
  [1, 0.1],
  [0.94, 0.34],
  [0.82, 0.6],
  [0.62, 0.8],
  [0.34, 0.93],
  [0, 1],
];

const HEM_LOBES = { mother: 5, little: 3 } as const;
const HEM_DEPTH = 0.06;
const HEIGHT = { mother: 0.96, little: 0.44 } as const;

/** Radius of the (undisplaced) dome at height `y`. */
const radiusAt = (radius: number, height: number, y: number): number => {
  const f = Math.min(1, Math.max(0, y / height));
  for (let i = 1; i < PROFILE.length; i++) {
    const a = PROFILE[i - 1];
    const b = PROFILE[i];
    if (a && b && f <= b[1]) {
      const t = (f - a[1]) / (b[1] - a[1] || 1);
      return radius * (a[0] + (b[0] - a[0]) * t);
    }
  }
  return 0;
};

/** The body's front surface z at (x, y), so features can sit on it. */
const frontZ = (radius: number, height: number, x: number, y: number): number => {
  const r = radiusAt(radius, height, y);
  return Math.sqrt(Math.max(r * r - x * x, 0));
};

/** A wavy-hemmed ghost: tall dome, scalloped skirt. The mother has a bow and lashes; the little one is simpler and cuter. */
export const buildGhost = (role: CritterRole, look: CritterLook): CritterParts => {
  const mother = role === 'mother';
  const footprint = mother ? MOTHER_FOOTPRINT : LITTLE_FOOTPRINT;
  const height = HEIGHT[role];
  const radius = footprint / 2 / (1 + HEM_DEPTH);
  const lobes = HEM_LOBES[role];

  const body = new LatheGeometry(profilePoints(PROFILE.map(([r, y]) => [r * radius, y * height] as const)), mother ? 36 : 24);
  const hem = height * 0.3;
  displaceAroundY(body, lobes, HEM_DEPTH, (y) => Math.max(0, 1 - y / hem));
  // Lift the hem between the lobes so the skirt outline is scalloped from the side too.
  const position = body.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    if (y >= hem) continue;
    const angle = Math.atan2(position.getZ(i), position.getX(i));
    const lift = height * 0.07 * (0.5 - 0.5 * Math.cos(lobes * angle)) * (1 - y / hem);
    position.setY(i, y + lift);
  }
  position.needsUpdate = true;
  body.computeVertexNormals();

  // The camera looks mostly straight down, so the face goes high on the dome, where the surface turns toward it.
  const eyeY = height * (mother ? 0.76 : 0.64);
  const eyeX = mother ? 0.145 : 0.085;
  const eyeZ = frontZ(radius, height, eyeX, eyeY) - 0.02;
  const face: FaceSpec = {
    shape: 'oval',
    eye: { x: eyeX, y: eyeY, z: eyeZ },
    size: mother ? { w: 0.07, h: 0.1, d: 0.05 } : { w: 0.058, h: 0.082, d: 0.04 },
    closedRadius: mother ? 0.085 : 0.06,
    tilt: 0,
    glowing: false,
  };

  const parts: BufferGeometry[] = [];
  const bow: BufferGeometry[] = [];
  // Blush and a small round mouth.
  const blushY = eyeY - height * (mother ? 0.085 : 0.1);
  const blushX = eyeX + (mother ? 0.1 : 0.06);
  for (const side of [-1, 1]) {
    parts.push(
      withHex(
        place(new SphereGeometry(mother ? 0.06 : 0.045, 12, 8), {
          x: side * blushX,
          y: blushY,
          z: frontZ(radius, height, blushX, blushY) - 0.012,
          sx: 1,
          sy: 0.6,
          sz: 0.3,
        }),
        look.playerAccent,
      ),
    );
  }
  const mouthY = eyeY - height * (mother ? 0.13 : 0.17);
  parts.push(
    withHex(
      place(new SphereGeometry(mother ? 0.04 : 0.03, 12, 8), {
        y: mouthY,
        z: frontZ(radius, height, 0, mouthY) - 0.012,
        sx: 1,
        sy: 1.15,
        sz: 0.35,
      }),
      look.eye,
    ),
  );

  if (mother) {
    // Long lashes at the outer corners of the eyes.
    for (const side of [-1, 1]) {
      parts.push(
        withHex(
          place(new SphereGeometry(0.05, 8, 6), {
            x: side * (eyeX + 0.075),
            y: eyeY + 0.075,
            z: frontZ(radius, height, eyeX + 0.075, eyeY + 0.075) - 0.012,
            sx: 1,
            sy: 0.14,
            sz: 0.3,
            rz: side * 0.55,
          }),
          look.eye,
        ),
      );
    }
    // Ribbon bow on the side of the dome.
    const bowX = 0.2;
    const bowY = height * 0.93;
    const bowZ = 0.02;
    bow.push(withHex(place(new SphereGeometry(0.05, 10, 8), { x: bowX, y: bowY + 0.01, z: bowZ }), look.playerAccent));
    for (const side of [-1, 1]) {
      // Loops are wide at the outside and meet in the knot, tilted up a little so they stand off the dome.
      bow.push(
        withHex(
          place(new ConeGeometry(0.085, 0.17, 12), { x: bowX + side * 0.095, y: bowY + 0.03, z: bowZ, rz: side * (Math.PI / 2) - side * 0.35 }),
          look.playerAccent,
        ),
      );
    }
  }

  return {
    body,
    details: mergeParts(parts),
    accessory: bow.length > 0 ? mergeParts(bow) : undefined,
    glow: null,
    face,
    joint: buildWisp(look.player),
    bodyColor: look.player,
    bodyEmissive: 0.25,
    bodyRoughness: 0.6,
  };
};