import {
  BoxGeometry,
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { displaceAroundY, mergeParts, place, withHex } from '../critters/geometry/shared';
import type { PropKind } from './sceneConfig';

/**
 * Procedural geometry for the decorative props (themed-scene-fx design section 4). Each builder returns parts in the prop's
 * own space: standing on y = 0, centered on x = 0 and z = 0, facing +z (toward the camera). Pure three.js geometry, no WebGL,
 * so the footprint and triangle budgets are tested in the node environment.
 *
 * All parts of a prop are vertex-colored, so a whole theme's props merge into one solid geometry and one glow geometry.
 * To replace a prop with real art later, swap its builder; the footprint table in propsLayout.ts is the contract.
 */

export interface FlameSpec {
  /** Where the flame's base sits, in the prop's own space. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface PropParts {
  /** Lit, vertex-colored body. */
  readonly solid: BufferGeometry;
  /** Unlit glowing parts (carved faces), vertex-colored, or null. */
  readonly glow: BufferGeometry | null;
  /** A candle flame to flicker, or null. The flame itself is one shared geometry (see `createFlameGeometry`). */
  readonly flame: FlameSpec | null;
}

const GLOW = '#FFC24D';
const WAX = '#FFF1D0';

/** A bare stand-in for the candle flame: a small teardrop. Shared by every flame. */
export const createFlameGeometry = (): BufferGeometry => {
  const flame = new SphereGeometry(0.06, 10, 8);
  flame.scale(0.8, 1.7, 0.8);
  flame.translate(0, 0.1, 0);
  return flame;
};

// ---------------------------------------------------------------- dark: Spooky Toybox

/** A small ridged pumpkin with a carved glowing face and a candle on top. */
const candleJack = (): PropParts => {
  const radius = 0.3;
  const squash = 0.82;
  const ry = radius * squash;
  const body = displaceAroundY(new SphereGeometry(radius, 20, 14), 8, 0.06);
  body.scale(1, squash, 1);
  body.translate(0, ry, 0);
  const solid: BufferGeometry[] = [withHex(body, '#E8721A')];
  // Candle: a wax stub on the crown.
  solid.push(withHex(place(new CylinderGeometry(0.055, 0.06, 0.16, 10), { y: ry * 2 + 0.05 }), WAX));
  solid.push(withHex(place(new CylinderGeometry(0.012, 0.012, 0.04, 6), { y: ry * 2 + 0.15 }), '#3A2E68'));

  // Carved face, flat shapes pressed onto the front of the dome.
  const frontZ = (x: number, y: number): number => radius * Math.sqrt(Math.max(1 - (x / radius) ** 2 - ((y - ry) / ry) ** 2, 0));
  const glow: BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    const x = sx * 0.1;
    const y = ry * 1.25;
    const eye = new Shape();
    eye.moveTo(-0.05, 0);
    eye.lineTo(0.05, 0);
    eye.lineTo(0, 0.09);
    eye.closePath();
    glow.push(withHex(place(new ExtrudeGeometry(eye, { depth: 0.03, bevelEnabled: false }), { x, y, z: frontZ(x, y) - 0.02 }), GLOW));
  }
  const smile = new Shape();
  smile.moveTo(-0.11, 0);
  smile.quadraticCurveTo(0, -0.16, 0.11, 0);
  smile.closePath();
  const sy = ry * 0.85;
  glow.push(withHex(place(new ExtrudeGeometry(smile, { depth: 0.03, bevelEnabled: false }), { y: sy, z: frontZ(0, sy) - 0.02 }), GLOW));
  return { solid: mergeParts(solid), glow: mergeParts(glow), flame: { x: 0, y: ry * 2 + 0.17, z: 0 } };
};

/** A rounded headstone with a raised cross on a small earth mound. */
const gravestone = (): PropParts => {
  const w = 0.3;
  const h = 0.8;
  const stone = new Shape();
  stone.moveTo(-w, 0);
  stone.lineTo(w, 0);
  stone.lineTo(w, h - w);
  stone.absarc(0, h - w, w, 0, Math.PI, false);
  stone.lineTo(-w, 0);
  const slab = new ExtrudeGeometry(stone, { depth: 0.14, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 10 });
  slab.translate(0, 0.08, -0.07);
  const parts: BufferGeometry[] = [
    withHex(slab, '#9A94B8'),
    withHex(place(new RoundedBoxGeometry(0.9, 0.12, 0.4, 2, 0.05), { y: 0.06 }), '#4A3A5C'),
    // Cross, standing on the stone's face.
    withHex(place(new BoxGeometry(0.07, 0.3, 0.03), { y: 0.55, z: 0.1 }), '#6E6794'),
    withHex(place(new BoxGeometry(0.2, 0.07, 0.03), { y: 0.62, z: 0.1 }), '#6E6794'),
    // A tuft of moss.
    withHex(place(new SphereGeometry(0.08, 8, 6), { x: -0.25, y: 0.12, z: 0.1, sy: 0.6 }), '#5E8C4A'),
  ];
  return { solid: mergeParts(parts), glow: null, flame: null };
};

/** One bat silhouette, wings spread, hanging by its ears (top at y = 0). */
const batShape = (): Shape => {
  const half: readonly (readonly [number, number])[] = [
    [0.03, 0],
    [0.05, 0.05],
    [0.07, 0],
    [0.19, 0.04],
    [0.16, -0.03],
    [0.13, -0.06],
    [0.1, -0.05],
    [0.07, -0.11],
    [0.03, -0.08],
  ];
  const shape = new Shape();
  shape.moveTo(0, -0.01);
  for (const [x, y] of half) shape.lineTo(x, y);
  for (let i = half.length - 1; i >= 0; i -= 1) shape.lineTo(-half[i][0], half[i][1]);
  shape.closePath();
  return shape;
};

/** A string of little bats between two posts. */
const batBunting = (): PropParts => {
  const span = 1.5;
  const top = 0.9;
  const sag = 0.2;
  const parts: BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    parts.push(withHex(place(new CylinderGeometry(0.035, 0.045, top, 8), { x: sx * span, y: top / 2 }), '#6E566C'));
    parts.push(withHex(place(new SphereGeometry(0.06, 8, 6), { x: sx * span, y: top + 0.02 }), '#A58EA0'));
  }
  const pointAt = (t: number): Vector3 => new Vector3(-span + 2 * span * t, top - sag * 4 * t * (1 - t), 0);
  const curve = new CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => pointAt(i / 8)));
  parts.push(withHex(new TubeGeometry(curve, 24, 0.014, 5, false), '#A58EA0'));
  const colors = ['#FF8A1F', '#B79BFF', '#2D2354'];
  const flags = 7;
  for (let i = 0; i < flags; i += 1) {
    const at = pointAt((i + 1) / (flags + 1));
    const bat = new ExtrudeGeometry(batShape(), { depth: 0.03, bevelEnabled: false });
    parts.push(withHex(place(bat, { x: at.x, y: at.y - 0.01, z: -0.015, sx: 1.1, sy: 1.1 }), colors[i % colors.length]));
  }
  return { solid: mergeParts(parts), glow: null, flame: null };
};

/** A trick-or-treat pail: an orange pumpkin bucket with a glowing carved face, a wire handle and a heap of candy. */
const candyPail = (): PropParts => {
  const height = 0.42;
  const rBottom = 0.22;
  const rTop = 0.3;
  const radiusAt = (y: number): number => rBottom + ((rTop - rBottom) * y) / height;
  const solid: BufferGeometry[] = [
    withHex(place(new CylinderGeometry(rTop, rBottom, height, 16), { y: height / 2 }), '#F07A12'),
    withHex(place(new TorusGeometry(rTop, 0.025, 5, 16), { y: height, rx: Math.PI / 2 }), '#C85F0A'),
    // Wire handle: an arch over the top, in the plane facing the camera's side.
    withHex(place(new TorusGeometry(rTop, 0.016, 5, 12, Math.PI), { y: height, sy: 0.85 }), '#3A2E68'),
  ];
  // The heap of candy inside the rim.
  const heap: readonly (readonly [number, number, number, number, string])[] = [
    [-0.1, 0.46, 0.04, 0.09, '#B79BFF'],
    [0.08, 0.47, -0.05, 0.09, '#7CF5B0'],
    [0.02, 0.49, 0.1, 0.08, '#FFE066'],
    [-0.04, 0.53, -0.04, 0.08, '#FF5C93'],
    [0.14, 0.45, 0.08, 0.07, '#B79BFF'],
    [-0.15, 0.45, -0.08, 0.07, '#FFE066'],
  ];
  for (const [x, y, z, r, color] of heap) solid.push(withHex(place(new SphereGeometry(r, 7, 5), { x, y, z }), color));
  // One wrapped candy that has fallen out in front: a body with a twist at each end.
  const candy = (color: string): BufferGeometry[] => [
    withHex(place(new CylinderGeometry(0.045, 0.045, 0.1, 8), { rz: Math.PI / 2 }), color),
    withHex(place(new ConeGeometry(0.06, 0.07, 6), { x: 0.085, rz: -Math.PI / 2 }), '#FFFFFF'),
    withHex(place(new ConeGeometry(0.06, 0.07, 6), { x: -0.085, rz: Math.PI / 2 }), '#FFFFFF'),
  ];
  for (const part of candy('#FF5C93')) solid.push(place(part, { x: 0.24, y: 0.05, z: 0.2, ry: 0.5 }));

  // Carved face, flat shapes pressed onto the front of the pail.
  const frontZ = (x: number, y: number): number => Math.sqrt(Math.max(radiusAt(y) ** 2 - x * x, 0));
  const glow: BufferGeometry[] = [];
  const eyeY = 0.25;
  for (const sx of [-1, 1]) {
    const x = sx * 0.08;
    const eye = new Shape();
    eye.moveTo(-0.04, 0);
    eye.lineTo(0.04, 0);
    eye.lineTo(0, 0.075);
    eye.closePath();
    glow.push(withHex(place(new ExtrudeGeometry(eye, { depth: 0.03, bevelEnabled: false }), { x, y: eyeY, z: frontZ(x, eyeY) - 0.02 }), GLOW));
  }
  const smile = new Shape();
  smile.moveTo(-0.09, 0);
  smile.quadraticCurveTo(0, -0.13, 0.09, 0);
  smile.closePath();
  const smileY = 0.17;
  glow.push(withHex(place(new ExtrudeGeometry(smile, { depth: 0.03, bevelEnabled: false }), { y: smileY, z: frontZ(0, smileY) - 0.02 }), GLOW));
  return { solid: mergeParts(solid), glow: mergeParts(glow), flame: null };
};
// ---------------------------------------------------------------- light: Bath Time

/** A pink soap bar with a few bubbles on top. */
const soapBar = (): PropParts => {
  const parts: BufferGeometry[] = [
    withHex(place(new RoundedBoxGeometry(0.8, 0.24, 0.5, 2, 0.09), { y: 0.12 }), '#FFB3D1'),
    withHex(place(new RoundedBoxGeometry(0.5, 0.02, 0.3, 2, 0.01), { y: 0.245 }), '#FF8FBB'),
    withHex(place(new SphereGeometry(0.1, 10, 7), { x: -0.22, y: 0.3, z: 0.05 }), '#F2FAFF'),
    withHex(place(new SphereGeometry(0.07, 10, 7), { x: -0.05, y: 0.29, z: -0.08 }), '#E1F3FF'),
    withHex(place(new SphereGeometry(0.05, 8, 6), { x: 0.2, y: 0.28, z: 0.06 }), '#F2FAFF'),
  ];
  return { solid: mergeParts(parts), glow: null, flame: null };
};

/** A yellow sponge with a green scrubbing side and pores. */
const sponge = (): PropParts => {
  const parts: BufferGeometry[] = [
    withHex(place(new RoundedBoxGeometry(0.76, 0.2, 0.54, 2, 0.07), { y: 0.1 }), '#FFD43B'),
    withHex(place(new RoundedBoxGeometry(0.76, 0.08, 0.54, 1, 0.035), { y: 0.04 }), '#3FB57A'),
  ];
  const pores: readonly (readonly [number, number])[] = [
    [-0.25, -0.12],
    [-0.1, 0.1],
    [0.05, -0.08],
    [0.22, 0.12],
    [0.27, -0.14],
    [-0.28, 0.14],
    [0.1, 0.16],
  ];
  for (const [px, pz] of pores) parts.push(withHex(place(new SphereGeometry(0.04, 6, 4), { x: px, y: 0.2, z: pz, sy: 0.5 }), '#D9A91E'));
  return { solid: mergeParts(parts), glow: null, flame: null };
};

/** A heap of soap bubbles. */
const bubbleCluster = (): PropParts => {
  const bubbles: readonly (readonly [number, number, number, number, string])[] = [
    [0, 0.25, 0, 0.25, '#DFF3FF'],
    [0.28, 0.17, 0.12, 0.17, '#F2FAFF'],
    [-0.27, 0.15, 0.1, 0.15, '#C9E8FF'],
    [-0.05, 0.14, 0.28, 0.14, '#F2FAFF'],
    [0.12, 0.12, -0.28, 0.12, '#C9E8FF'],
    [-0.12, 0.5, 0.05, 0.12, '#FFFFFF'],
  ];
  const parts = bubbles.map(([x, y, z, r, color]) => withHex(place(new SphereGeometry(r, 10, 7), { x, y, z }), color));
  return { solid: mergeParts(parts), glow: null, flame: null };
};

/** A shampoo bottle: blue body, white label, coral cap with a pump. */
const shampooBottle = (): PropParts => {
  const parts: BufferGeometry[] = [
    withHex(place(new CylinderGeometry(0.17, 0.17, 0.6, 20), { y: 0.3 }), '#7CC8FF'),
    withHex(place(new SphereGeometry(0.17, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), { y: 0.6 }), '#7CC8FF'),
    withHex(place(new CylinderGeometry(0.172, 0.172, 0.24, 20), { y: 0.3 }), '#FFFFFF'),
    withHex(place(new CylinderGeometry(0.07, 0.07, 0.1, 12), { y: 0.78 }), '#FF6B57'),
    withHex(place(new CylinderGeometry(0.035, 0.035, 0.1, 8), { y: 0.88 }), '#FF6B57'),
    withHex(place(new BoxGeometry(0.16, 0.04, 0.04), { x: 0.06, y: 0.94 }), '#FF6B57'),
    withHex(place(new SphereGeometry(0.05, 10, 8), { y: 0.32, z: 0.165, sz: 0.3 }), '#FF6B57'),
  ];
  return { solid: mergeParts(parts), glow: null, flame: null };
};

/** A coral swim ring with four white stripes, lying flat. */
const swimRing = (): PropParts => {
  const major = 0.42;
  const minor = 0.14;
  const parts: BufferGeometry[] = [withHex(place(new TorusGeometry(major, minor, 10, 22), { y: minor, rx: Math.PI / 2 }), '#FF6B57')];
  for (let i = 0; i < 4; i += 1) {
    const stripe = new TorusGeometry(major, minor * 1.03, 10, 4, Math.PI / 6);
    stripe.rotateZ(i * (Math.PI / 2) - Math.PI / 12);
    parts.push(withHex(place(stripe, { y: minor, rx: Math.PI / 2 }), '#FFFFFF'));
  }
  return { solid: mergeParts(parts), glow: null, flame: null };
};

/** Two different towels hung over a chrome rail on two posts: a white one with stripes and a shorter yellow one. */
const towel = (): PropParts => {
  const span = 1.45;
  const railY = 0.95;
  const parts: BufferGeometry[] = [];
  for (const sx of [-1, 1]) parts.push(withHex(place(new CylinderGeometry(0.035, 0.045, railY, 8), { x: sx * span, y: railY / 2 }), '#C9D3DD'));
  parts.push(withHex(place(new CylinderGeometry(0.03, 0.03, span * 2, 8), { y: railY, rz: Math.PI / 2 }), '#C9D3DD'));

  /** One towel draped over the rail: a longer front panel, a shorter back panel and the fold on top. */
  const drape = (cx: number, width: number, drop: number, color: string, stripes: readonly string[]): void => {
    parts.push(withHex(place(new BoxGeometry(width, drop, 0.03), { x: cx, y: railY - drop / 2, z: 0.055 }), color));
    parts.push(withHex(place(new BoxGeometry(width, drop - 0.1, 0.03), { x: cx, y: railY - (drop - 0.1) / 2, z: -0.055 }), color));
    parts.push(withHex(place(new BoxGeometry(width, 0.03, 0.14), { x: cx, y: railY + 0.045 }), color));
    stripes.forEach((stripe, i) => {
      parts.push(withHex(place(new BoxGeometry(width + 0.005, 0.06, 0.034), { x: cx, y: railY - drop + 0.1 + i * 0.1, z: 0.055 }), stripe));
    });
  };
  drape(-0.65, 0.9, 0.6, '#FFFFFF', ['#7CC8FF', '#FF6B57']);
  drape(0.55, 0.7, 0.45, '#FFD43B', ['#FFFFFF']);
  return { solid: mergeParts(parts), glow: null, flame: null };
};
const BUILDERS: Readonly<Record<PropKind, () => PropParts>> = {
  candleJack,
  gravestone,
  batBunting,
  candyPail,
  soapBar,
  sponge,
  bubbleCluster,
  shampooBottle,
  swimRing,
  towel,
};

/** Builds one prop (scale 1, local space). */
export const buildProp = (kind: PropKind): PropParts => BUILDERS[kind]();
