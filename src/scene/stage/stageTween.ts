/**
 * Pure helpers for tweening scene values (fog, light colors and intensities). They work on plain
 * numbers and `{ r, g, b }` objects so they can be tested without Three.js, and they write into a
 * caller-supplied output so the animation `onUpdate` allocates nothing.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;

/** Clamp to 0..1; NaN becomes 0. */
export const clamp01 = (t: number): number => (t > 1 ? 1 : t > 0 ? t : 0);

/** Parse `#RRGGBB` into 0..255 channels, writing into `out`. Throws on malformed input. */
export const hexToRgb = (hex: string, out: Rgb = { r: 0, g: 0, b: 0 }): Rgb => {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) throw new Error(`Not a #RRGGBB color: ${hex}`);
  out.r = parseInt(hex.slice(1, 3), 16);
  out.g = parseInt(hex.slice(3, 5), 16);
  out.b = parseInt(hex.slice(5, 7), 16);
  return out;
};

const channel = (n: number): string => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0');

export const rgbToHex = (rgb: Rgb): string => `#${channel(rgb.r)}${channel(rgb.g)}${channel(rgb.b)}`.toUpperCase();

/** Linear per-channel blend of two colors into `out` (`t` is clamped to 0..1). */
export const lerpRgb = (from: Rgb, to: Rgb, t: number, out: Rgb): Rgb => {
  const k = clamp01(t);
  out.r = lerp(from.r, to.r, k);
  out.g = lerp(from.g, to.g, k);
  out.b = lerp(from.b, to.b, k);
  return out;
};

/** Blend two [x, y, z] positions into `out`. */
export const lerpVec3 = (
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  t: number,
  out: [number, number, number],
): [number, number, number] => {
  const k = clamp01(t);
  out[0] = lerp(from[0], to[0], k);
  out[1] = lerp(from[1], to[1], k);
  out[2] = lerp(from[2], to[2], k);
  return out;
};
