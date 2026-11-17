import { THEMES } from './theme/themes';
import type { ThemeId } from './theme/themes';
import type { ConfettiKind } from '../scene/stage/sceneConfig';

/**
 * The shapes of the win confetti (themed-scene-fx design section 7). Pure data and pure functions, so they are testable in
 * the node environment; `Confetti.tsx` turns them into DOM elements and the CSS classes in `index.css` draw the clipped
 * shapes. Dark: stars, candy corn, bats and dots. Light: soap bubbles, rubber ducks, flowers and dots.
 */

/** What the component needs to know to draw a piece of a kind. */
export interface ConfettiShape {
  /** CSS class modifier: the piece gets `confetti__piece--<cssClass>`. */
  readonly cssClass: string;
  /** Piece height as a multiple of its width. */
  readonly aspect: number;
  /** Size multiplier, so detailed shapes (ducks, flowers) are big enough to read. */
  readonly scale: number;
  /** True when the piece is filled with the plan color; false when the shape draws its own colors (the duck). */
  readonly usesPieceColor: boolean;
}

export const CONFETTI_SHAPES: Readonly<Record<ConfettiKind, ConfettiShape>> = {
  star: { cssClass: 'star', aspect: 1, scale: 1.6, usesPieceColor: true },
  candyCorn: { cssClass: 'candy-corn', aspect: 1.15, scale: 1.5, usesPieceColor: true },
  bat: { cssClass: 'bat', aspect: 0.55, scale: 2, usesPieceColor: true },
  dot: { cssClass: 'dot', aspect: 1, scale: 1, usesPieceColor: true },
  bubble: { cssClass: 'bubble', aspect: 1, scale: 1.8, usesPieceColor: true },
  duck: { cssClass: 'duck', aspect: 1, scale: 2.4, usesPieceColor: false },
  flower: { cssClass: 'flower', aspect: 1, scale: 2, usesPieceColor: true },
};

/**
 * One kind per piece, drawn from the theme's own list in its config. `random` returns values in [0, 1) and is injectable,
 * so the result is deterministic in tests.
 */
export const confettiKinds = (themeId: ThemeId, count: number, random: () => number): ConfettiKind[] => {
  const kinds = THEMES[themeId].scene.confetti.kinds;
  if (kinds.length === 0) return [];
  return Array.from({ length: Math.max(0, Math.floor(count)) }, () => kinds[Math.min(kinds.length - 1, Math.floor(random() * kinds.length))]);
};

/** A small yellow rubber duck facing right, as an SVG data URI (no file). The duck stays classic yellow (decision D4). */
export const duckImage = (): string => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' +
    '<path d="M4 20c0-5 4-8 8-8 1-4 4-7 8-7s7 3 7 7c0 2-1 3-2 4 2 1 3 3 3 5 0 4-4 7-12 7S4 25 4 20z" fill="#FFD43B" stroke="#1F2A44" stroke-width="2" stroke-linejoin="round"/>' +
    '<path d="M25 11l5 2-5 3z" fill="#FF8A1F" stroke="#1F2A44" stroke-width="1.5" stroke-linejoin="round"/>' +
    '<circle cx="21" cy="10" r="1.6" fill="#1F2A44"/>' +
    '<path d="M10 21c2 3 6 3 8 1" fill="none" stroke="#E0A800" stroke-width="2" stroke-linecap="round"/>' +
    '</svg>';
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};

/** A five-petal flower in `color` with a yellow center, as an SVG data URI. `color` must be a `#rrggbb` string. */
export const flowerImage = (color: string): string => {
  const petals = [0, 72, 144, 216, 288]
    .map((deg) => `<ellipse cx="16" cy="8" rx="5" ry="7" fill="${color}" stroke="#1F2A44" stroke-width="1.2" transform="rotate(${deg} 16 16)"/>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${petals}<circle cx="16" cy="16" r="4.5" fill="#FFD43B" stroke="#1F2A44" stroke-width="1.2"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};
