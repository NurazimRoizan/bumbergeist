import { animate } from 'animejs';
import type { JSAnimation } from 'animejs';

/**
 * The overlay's calm motion (tutorial requirement 6.5, task 4.2): a bubble that rises and fades in, a spotlight that
 * settles in, and a hand that bobs slowly. Every animation is anime.js on an element's ref, only `transform` and
 * `opacity`, and React never sets those two properties on these elements (it sets `left`, `top`, `width`, `height`).
 * Nothing runs under `prefers-reduced-motion: reduce`. Each function returns what to cancel on cleanup.
 */

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The bubble rises 12 px and fades in over 250 ms. */
export function riseIn(element: HTMLElement): JSAnimation | null {
  if (prefersReducedMotion()) return null;
  // Hidden before the first paint, so the finished bubble never flashes for one frame before it starts to rise.
  element.style.opacity = '0';
  return animate(element, { opacity: [0, 1], translateY: [12, 0], duration: 250, ease: 'outQuad' });
}

/**
 * The spotlight ring settles in: it starts a little larger and eases onto the control over 250 ms. Its opacity is never
 * touched, because the same box casts the dimming: fading it would flash the whole screen bright between two steps.
 */
export function settleIn(element: HTMLElement): JSAnimation | null {
  if (prefersReducedMotion()) return null;
  return animate(element, { scale: [1.08, 1], duration: 250, ease: 'outQuad' });
}

/** The hand bobs 5 px up and down, slowly (one cycle about 1.8 s, far below three flashes a second). */
export function bob(element: HTMLElement): JSAnimation | null {
  if (prefersReducedMotion()) return null;
  return animate(element, { translateY: [0, -5], duration: 900, loop: true, alternate: true, ease: 'inOutSine' });
}

/**
 * On a step where the child only looks, the ring breathes instead of a hand: it draws in by 4 px on every side and back,
 * about once every 2.2 s. Inward and by the same few pixels on a small chip as on the whole board, so it never grows
 * into the bubble or the other ring next to it. Scale only, so the dimming it outlines never flickers.
 */
export function breathe(element: HTMLElement, size: { readonly width: number; readonly height: number }): JSAnimation | null {
  if (prefersReducedMotion()) return null;
  const inset = 4;
  const sx = size.width > inset * 4 ? 1 - (inset * 2) / size.width : 1;
  const sy = size.height > inset * 4 ? 1 - (inset * 2) / size.height : 1;
  return animate(element, { scaleX: [1, sx], scaleY: [1, sy], duration: 1100, loop: true, alternate: true, ease: 'inOutSine' });
}

/** Cancels animations and gives the element back to the stylesheet. */
export function stopMotion(animations: readonly (JSAnimation | null)[]): void {
  for (const animation of animations) animation?.cancel();
}
