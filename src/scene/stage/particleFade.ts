/**
 * How strongly the ambient particles show (0 to 1), written by `ThemeTransition` while a theme change fades the old layer
 * out and the new one in, and read by the particle layer when it writes instance sizes. A plain number: no React state.
 */
let strength = 1;

export const getParticleFade = (): number => strength;
export const setParticleFade = (value: number): void => {
  strength = Math.min(1, Math.max(0, value));
};