import { useThemeStore } from '../store/themeStore';
import { THEMES } from './theme/themes';
import { COLORS } from './tokens';

/** One confetti piece. Pure data; the component turns it into a DOM element and an animation. */
export interface ConfettiPiece {
  /** Start position as a fraction of the overlay width (0..1). */
  x: number;
  /** Sideways drift in px (-120..120). */
  drift: number;
  /** Fall distance as a fraction of the overlay height (0.7..1.0). */
  fall: number;
  /** Total rotation in degrees (-720..720). */
  rotation: number;
  /** Square side in px (6..12). */
  size: number;
  /** Start delay in ms (0..600). */
  delay: number;
  /** Fall time in ms (1200..1900). */
  duration: number;
  color: string;
}

/** The confetti colors of the active theme (from its scene config). Read at use time so a theme switch is picked up. */
export const confettiPalette = (): readonly string[] => THEMES[useThemeStore.getState().themeId].scene.confetti.colors;

/** The whole burst, delays included, ends within this many ms. */
export const CONFETTI_MAX_TOTAL_MS = 2500;

const between = (random: () => number, min: number, max: number): number => min + random() * (max - min);

/**
 * Describes a burst of `count` pieces. `random` must return values in [0, 1)
 * and is injectable so the plan is deterministic in tests.
 */
export const planConfetti = (count: number, random: () => number): ConfettiPiece[] => {
  const palette = confettiPalette();
  return Array.from({ length: Math.max(0, Math.floor(count)) }, () => {
    const colorIndex = Math.min(palette.length - 1, Math.floor(random() * palette.length));
    return {
      x: between(random, 0, 1),
      drift: between(random, -120, 120),
      fall: between(random, 0.7, 1),
      rotation: between(random, -720, 720),
      size: between(random, 6, 12),
      delay: between(random, 0, 600),
      duration: between(random, 1200, 1900),
      color: palette[colorIndex] ?? COLORS.peek,
    };
  });
};
