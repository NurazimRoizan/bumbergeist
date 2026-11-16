import { CatmullRomCurve3, ExtrudeGeometry, Shape, SphereGeometry, TubeGeometry, Vector3, CylinderGeometry, BoxGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { LITTLE_FOOTPRINT, MOTHER_FOOTPRINT } from '../critterSpec';
import type { CritterRole } from '../critterSpec';
import type { CritterLook } from '../critterLook';
import type { CritterParts, FaceSpec } from '../modelTypes';
import { buildVine } from './joints';
import { displaceAroundY, mergeParts, place, withHex } from './shared';

const RIDGES = 8;
const RIDGE_DEPTH = 0.06;
/** How squashed the body is: a pumpkin is wider than it is tall. */
const SQUASH = { mother: 0.85, little: 0.62 } as const;

/** The carved smile: a half-moon, flat edge on top. */
const smileShape = (w: number, h: number): Shape => {
  const shape = new Shape();
  shape.moveTo(-w, 0);
  shape.quadraticCurveTo(0, -h * 2, w, 0);
  shape.lineTo(-w, 0);
  return shape;
};

/** A ridged, squashed jack-o'-lantern with a glowing carved face. The mother has a leaf crown and a curled vine. */
export const buildPumpkin = (role: CritterRole, look: CritterLook): CritterParts => {
  const mother = role === 'mother';
  const footprint = mother ? MOTHER_FOOTPRINT : LITTLE_FOOTPRINT;
  const radius = footprint / 2 / (1 + RIDGE_DEPTH);
  const ry = radius * SQUASH[role];
  const cy = ry;
  const top = cy + ry;

  // Ridges are measured around the sphere's own axis, so displace before squashing and moving it up.
  const ridged = displaceAroundY(mother ? new SphereGeometry(radius, 40, 28) : new SphereGeometry(radius, 28, 16), RIDGES, RIDGE_DEPTH);
  ridged.scale(1, SQUASH[role], 1);
  ridged.translate(0, cy, 0);

  const frontZ = (x: number, y: number): number => {
    const u = x / radius;
    const v = (y - cy) / ry;
    return radius * Math.sqrt(Math.max(1 - u * u - v * v, 0));
  };

  const eyeX = mother ? 0.17 : 0.1;
  // High on the dome, facing the downward-looking camera (eyes above, grin below them).
  const eyeY = cy + ry * (mother ? 0.66 : 0.78);
  const face: FaceSpec = {
    shape: 'triangle',
    eye: { x: eyeX, y: eyeY, z: frontZ(eyeX, eyeY) - 0.03 },
    size: mother ? { w: 0.085, h: 0.095, d: 0.06 } : { w: 0.06, h: 0.07, d: 0.05 },
    closedRadius: mother ? 0.075 : 0.05,
    tilt: 0.28, // slanted inward: a cheeky look, not an angry one
    glowing: true,
  };

  const details: BufferGeometry[] = [];
  const glow: BufferGeometry[] = [];

  // The carved grin (glowing) with two little teeth (body-colored) hanging from its top edge.
  const mouthY = cy + ry * (mother ? 0.3 : 0.18);
  const mouthW = mother ? 0.22 : 0.12;
  const mouthH = mother ? 0.1 : 0.07;
  glow.push(
    place(new ExtrudeGeometry(smileShape(mouthW, mouthH), { depth: 0.06, bevelEnabled: false }), {
      y: mouthY + mouthH * 0.45,
      z: frontZ(0, mouthY) - 0.04,
    }),
  );
  for (const side of [-1, 1]) {
    details.push(
      withHex(
        place(new BoxGeometry(mother ? 0.05 : 0.035, mother ? 0.05 : 0.035, 0.05), {
          x: side * mouthW * 0.42,
          y: mouthY + mouthH * 0.4,
          z: frontZ(side * mouthW * 0.42, mouthY) - 0.025,
        }),
        look.enemyBody,
      ),
    );
  }
  // Round cheeks, a touch cuter.
  for (const side of [-1, 1]) {
    const cx = side * (mother ? 0.3 : 0.18);
    const cyy = cy + ry * 0.4;
    details.push(
      withHex(
        place(new SphereGeometry(mother ? 0.05 : 0.035, 10, 8), { x: cx, y: cyy, z: frontZ(cx, cyy) - 0.01, sy: 0.65, sz: 0.3 }),
        look.enemyBody,
      ),
    );
  }

  // Stem (leaning a little) in the accent green.
  const stemH = mother ? 0.22 : 0.09;
  const stem = new CylinderGeometry(mother ? 0.045 : 0.03, mother ? 0.07 : 0.045, stemH, 10);
  details.push(withHex(place(stem, { y: top - 0.02 + stemH / 2, x: mother ? 0.02 : 0.01, rz: -0.18 }), look.enemyAccent));

  if (mother) {
    // Leaf crown: four flat leaves around the stem's base.
    for (let k = 0; k < 4; k++) {
      const angle = (k * Math.PI) / 2 + Math.PI / 4;
      details.push(
        withHex(
          place(new SphereGeometry(0.085, 10, 8), {
            x: Math.cos(angle) * 0.13,
            y: top + 0.01,
            z: Math.sin(angle) * 0.13,
            sx: 1.3,
            sy: 0.22,
            sz: 0.6,
            ry: -angle,
            rz: 0.25,
          }),
          look.enemyAccent,
        ),
      );
    }
    // Curled vine rising beside the stem.
    const curve = new CatmullRomCurve3([
      new Vector3(0.09, top + 0.04, 0.02),
      new Vector3(0.2, top + 0.14, 0.04),
      new Vector3(0.22, top + 0.27, 0.0),
      new Vector3(0.14, top + 0.31, -0.03),
      new Vector3(0.12, top + 0.25, 0.0),
    ]);
    details.push(withHex(new TubeGeometry(curve, 24, 0.014, 6, false), look.enemyAccent));
  }

  return {
    body: ridged,
    details: mergeParts(details),
    glow: mergeParts(glow),
    face,
    joint: buildVine(look.enemyAccent),
    bodyColor: look.enemy,
    bodyEmissive: 0,
    bodyRoughness: 0.5,
  };
};