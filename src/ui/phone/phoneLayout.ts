/**
 * The phone layout: portrait screens at most 640 CSS px wide (decision D26: phones are played in portrait).
 * The stylesheet uses the same two numbers in `@media (max-aspect-ratio: 1/1) and (max-width: 640px)`;
 * keep them equal (phoneLayout.test.ts reads the stylesheet to check). Nothing here looks at the user agent.
 */

/** The widest screen that gets the phone layout, in CSS px. */
export const PHONE_MAX_WIDTH = 640;

/** The media query the stylesheet uses; the same test as `isPhoneLayout`. */
export const PHONE_MEDIA_QUERY = `(max-aspect-ratio: 1/1) and (max-width: ${PHONE_MAX_WIDTH}px)`;

/** True for a portrait screen (height at least as large as width) that is at most `PHONE_MAX_WIDTH` wide. */
export function isPhoneLayout(width: number, height: number): boolean {
  return width <= PHONE_MAX_WIDTH && width <= height;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Side of a belt slot on the phone layout: 15% of the width, between 48 and 64 px (the stylesheet's `clamp(48px, 15vw, 64px)`). */
export function phoneSlotSize(width: number): number {
  return clamp(width * 0.15, 48, 64);
}

/** Side of a sticker card on the phone layout: 20% of the width, between 72 and 88 px. */
export function phoneCardSize(width: number): number {
  return clamp(width * 0.2, 72, 88);
}
