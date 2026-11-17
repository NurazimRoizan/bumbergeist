/**
 * Lets `ThemeTransition` ask the effect player to finish whatever effect is playing (design section 8, phase 0), without the
 * two components knowing each other. The effect player registers its `settleAll` while it is mounted.
 */
let settler: (() => void) | null = null;

export const setEffectSettler = (fn: (() => void) | null): void => {
  settler = fn;
};

export const settleEffects = (): void => {
  settler?.();
};