import { SCENE_CONFIGS } from './sceneConfig';
import type { PropKind, SceneThemeKey } from './sceneConfig';
import { FRAME_OUTER } from './frameGeometry';

/**
 * Where each decorative prop stands. Pure numbers (no Three.js), so the layout is testable.
 *
 * Props stand on the ground plane (y = 0) outside the board frame, on the sides and at the back, where the camera shows
 * extra floor. Every footprint is an axis-aligned box (half-width `hx` along x, half-depth `hz` along z) so the checks stay simple.
 *
 * Limits (all enforced by propsLayout.test.ts):
 * - the frame's outer edge is `FRAME_OUTER` (= the camera margin, 4.2); props keep `MIN_GAP` away from it;
 * - the front keep-out band: nothing at z > `FRONT_KEEP_OUT_Z`, so no prop stands between the camera and the tiles;
 * - props must be in view in landscape: derived from the 1024x768 camera fit (the narrowest landscape size we support):
 *   the floor is visible to |x| = 6.0 at z = 0 and 4.9 at z = 4, and back to z = -7.4. The limits below keep a margin.
 * Portrait may crop props (requirement 3.6).
 */
export const MIN_GAP = 0.1;
export const FRONT_KEEP_OUT_Z = 2;
/** Furthest |x| a prop may reach (its outer edge) and furthest back z, so it is visible at 1024x768. */
export const LANDSCAPE_MAX_X = 5;
export const LANDSCAPE_MAX_BACK_Z = -7;

export interface Footprint {
  readonly hx: number;
  readonly hz: number;
}

/** Natural footprint (scale 1) of each prop; the builder in propBuilders.ts must stay inside it. */
export const PROP_FOOTPRINTS: Readonly<Record<PropKind, Footprint>> = {
  candleJack: { hx: 0.35, hz: 0.35 },
  gravestone: { hx: 0.45, hz: 0.25 },
  batBunting: { hx: 1.6, hz: 0.15 },
  candyPail: { hx: 0.4, hz: 0.4 },
  soapBar: { hx: 0.45, hz: 0.3 },
  sponge: { hx: 0.4, hz: 0.3 },
  bubbleCluster: { hx: 0.45, hz: 0.45 },
  shampooBottle: { hx: 0.25, hz: 0.25 },
  swimRing: { hx: 0.65, hz: 0.65 },
  towel: { hx: 1.6, hz: 0.15 }, // hangs over a rail, like the bunting
};

interface Slot {
  readonly x: number;
  readonly z: number;
  /** Turn about the vertical axis, radians. */
  readonly rotationY: number;
}

/**
 * Both themes use the SAME slots: slot i holds a prop of similar size in each theme (dark candle jack / light shampoo bottle,
 * and so on), so replacing a prop's design never moves anything. The order matches props in each scene config.
 */
const SLOTS: readonly Slot[] = [
  { x: -4.65, z: -1.5, rotationY: 0.5 }, // left side: candle jack / shampoo bottle
  { x: 4.65, z: -1.5, rotationY: 0 }, // right side: candle jack (small) / sponge
  { x: 3.7, z: -5.2, rotationY: -0.5 }, // back right: candle jack (big) / bubble cluster
  { x: -4.2, z: -5.1, rotationY: 0.35 }, // back left: gravestone / soap bar
  { x: 1, z: -4.9, rotationY: 0 }, // back center, long and thin: bat bunting / hanging towel
  { x: -2.2, z: -5.4, rotationY: 0.3 }, // back left of center: candy pail / swim ring
];

/** How much two props sharing a slot may differ in half-width and half-depth. */
export const SLOT_SIZE_TOLERANCE = 0.12;

export interface PropPlacement {
  readonly kind: PropKind;
  readonly x: number;
  readonly z: number;
  readonly rotationY: number;
  /** Size multiplier from the config. */
  readonly scale: number;
  /** Half-width and half-depth of the prop's own footprint (scale applied, before turning); the builders stay inside it. */
  readonly localHx: number;
  readonly localHz: number;
  /** Half-width and half-depth of the box that holds the footprint after otationY (what the layout rules check). */
  readonly hx: number;
  readonly hz: number;
}

/** The placements for a theme: kinds and scales come from the scene config, positions from the table above. */
export const propsLayout = (theme: SceneThemeKey): readonly PropPlacement[] => {
  const props = SCENE_CONFIGS[theme].props;
    return props.map((prop, i) => {
    const slot = SLOTS[i];
    const base = PROP_FOOTPRINTS[prop.kind];
    const localHx = base.hx * prop.scale;
    const localHz = base.hz * prop.scale;
    // A round footprint (hx = hz) keeps its size however it is turned.
    const round = localHx === localHz;
    const cos = round ? 1 : Math.abs(Math.cos(slot.rotationY));
    const sin = round ? 0 : Math.abs(Math.sin(slot.rotationY));
    return {
      kind: prop.kind,
      x: slot.x,
      z: slot.z,
      rotationY: slot.rotationY,
      scale: prop.scale,
      localHx,
      localHz,
      hx: localHx * cos + localHz * sin,
      hz: localHx * sin + localHz * cos,
    };
  });
};

/** Number of shared slots (the test checks every theme configures exactly this many props). */
export const slotCount = (): number => SLOTS.length;

/** True when two footprints are at least `gap` apart on x or on z. */
export const footprintsClear = (
  a: { x: number; z: number; hx: number; hz: number },
  b: { x: number; z: number; hx: number; hz: number },
  gap: number,
): boolean => Math.abs(a.x - b.x) >= a.hx + b.hx + gap || Math.abs(a.z - b.z) >= a.hz + b.hz + gap;

/** The board plus frame as a footprint, for `footprintsClear`. */
export const FRAME_FOOTPRINT = { x: 0, z: 0, hx: FRAME_OUTER, hz: FRAME_OUTER } as const;
