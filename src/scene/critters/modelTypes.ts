import type { BufferGeometry, Material } from 'three';

/** Where and how big the two eyes are, in the model's own space (the model stands on y = 0, facing +z). */
export interface FaceSpec {
  readonly shape: 'oval' | 'triangle';
  /** Centre of the left eye; the right eye mirrors it across x = 0. */
  readonly eye: { readonly x: number; readonly y: number; readonly z: number };
  /** Open-eye size: radii for an oval, half-width and half-height for a triangle. */
  readonly size: { readonly w: number; readonly h: number; readonly d: number };
  /** Radius of the closed (sleeping) arc. */
  readonly closedRadius: number;
  /** Slant of the eyes in radians (positive tilts the outer end up): cheeky for the pumpkin. */
  readonly tilt: number;
  /** True when the eyes are carved glowing shapes, false for dark painted eyes. */
  readonly glowing: boolean;
}

/** Everything one character role needs to be drawn: shared by every segment of that kind. */
export interface ModelAssets {
  readonly body: { readonly geometry: BufferGeometry; readonly material: Material };
  readonly details: { readonly geometry: BufferGeometry; readonly material: Material };
  readonly glow: { readonly geometry: BufferGeometry; readonly material: Material } | null;
  readonly face: {
    readonly spec: FaceSpec;
    readonly open: BufferGeometry;
    readonly closed: BufferGeometry;
    readonly material: Material;
  };
  /** Hidden while the shield is worn (so it cannot poke through it), or null. */
  readonly accessory: BufferGeometry | null;
  /** The themed shield worn by the mother while SHIELDED (hidden otherwise), or null for the little one. */
  readonly shield: { readonly geometry: BufferGeometry; readonly material: Material; readonly hidesEyes: boolean } | null;
  /** The joint toward the next little one (one geometry for all four directions), colored for this species. */
  readonly joint: { readonly geometry: BufferGeometry; readonly material: Material };
  /** The height of the model's top (the tallest point, including accessories). */
  readonly top: number;
}

/** Geometry parts a factory returns; materials are created from these in `critterAssets.ts`. */
export interface CritterParts {
  readonly body: BufferGeometry;
  /** Vertex-colored accents and static features (blush, bow, mouth, stem). */
  readonly details: BufferGeometry;
  /** Unlit glowing features (the pumpkin's carved face), or null. */
  readonly glow: BufferGeometry | null;
  readonly face: FaceSpec;
  /** An accessory drawn with the accent material that hides while the shield is worn (the ghost's bow), or null. */
  readonly accessory?: BufferGeometry;
  readonly joint: BufferGeometry;
  readonly bodyColor: string;
  readonly bodyEmissive: number;
  readonly bodyRoughness: number;
  /** Rubber-toy shine (0 for none); the body becomes a physical material when set. */
  readonly clearcoat?: number;
  /** Below 1 the joint is drawn translucent (ripples, bubbles). */
  readonly jointOpacity?: number;
}