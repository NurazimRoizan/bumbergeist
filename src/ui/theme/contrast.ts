/**
 * WCAG 2.x color contrast math. Pure functions with no DOM, so palettes can be checked in
 * Vitest's node environment.
 */

export type Rgb = readonly [number, number, number];

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Parses `#rgb` or `#rrggbb` into 0-255 channels. Throws on anything else. */
export const parseHex = (hex: string): Rgb => {
  const match = HEX_RE.exec(hex);
  if (!match) throw new Error(`Invalid hex color: "${hex}"`);
  const digits = match[1] ?? '';
  const full = digits.length === 3 ? digits.replace(/./g, (c) => c + c) : digits;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
};

const linearize = (channel: number): number => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** Relative luminance in [0, 1] (0 = black, 1 = white), per WCAG. */
export const relativeLuminance = (hex: string): number => {
  const [r, g, b] = parseHex(hex);
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
};

/** Contrast ratio in [1, 21]. Symmetric: the order of the two colors does not matter. */
export const contrastRatio = (a: string, b: string): number => {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
};

/** WCAG AA thresholds used by the theme tests. */
export const AA_TEXT = 4.5;
export const AA_LARGE_TEXT_AND_UI = 3;
