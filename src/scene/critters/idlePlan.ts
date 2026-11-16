import type { SpeciesKey, ThemeId } from '../../ui/theme/themes';
import type { CritterRole } from './critterSpec';

/**
 * Pure idle-animation parameters (themed-critters design section 5). No three.js or anime.js imports.
 * Every value is a half-swing around the neutral pose, so the creature never leaves its tile.
 */
export interface IdlePlan {
  /** One leg of the back-and-forth, in ms (a full cycle is twice this). */
  readonly periodMs: number;
  /** Height swing in board units (<= IDLE_MAX_POSITION). */
  readonly bob: number;
  /** Side-to-side shuffle in board units (<= IDLE_MAX_POSITION). */
  readonly shuffle: number;
  /** Roll about the viewing axis in radians (<= IDLE_MAX_ROTATION). */
  readonly sway: number;
  /** Squash-and-stretch as a change of the y scale (small). */
  readonly squash: number;
  /** Brightness range of the glowing face (1 = full), or null for no flicker. */
  readonly glow: { readonly min: number; readonly max: number } | null;
  /** Where in the cycle this segment starts, so neighbours are out of step. */
  readonly phaseMs: number;
}

export const IDLE_MAX_POSITION = 0.06;
export const IDLE_MAX_ROTATION = (6 * Math.PI) / 180;
/** Nothing in an idle loop may flash faster than this (WCAG 2.3.1). */
export const IDLE_MAX_FLASHES_PER_SECOND = 3;

const deg = (degrees: number): number => (degrees * Math.PI) / 180;
const GOLDEN = 0.6180339887;

type Motion = Omit<IdlePlan, 'phaseMs'>;
const NONE = { bob: 0, shuffle: 0, sway: 0, squash: 0, glow: null } as const;

/** Per character: ghost floats and sways, pumpkin squashes and flickers, duck waddles, crab shuffles. */
const motionFor = (themeId: ThemeId, species: SpeciesKey, role: CritterRole): Motion => {
  const small = role === 'little' ? 0.8 : 1;
  if (themeId === 'spooky-dark') {
    if (species === 'PLAYER') return { ...NONE, periodMs: 1300, bob: 0.05 * small, sway: deg(4) };
    return { ...NONE, periodMs: 1500, squash: 0.04, glow: { min: 0.75, max: 1 } };
  }
  if (species === 'PLAYER') return { ...NONE, periodMs: 650, bob: 0.03 * small, sway: deg(5) };
  return { ...NONE, periodMs: 800, shuffle: 0.03 * small, sway: deg(3) };
};

/**
 * Spreads cells over the cycle with the golden ratio, so any two cells (and especially neighbours) start at
 * different points and a family never moves in lockstep.
 */
export const phaseFor = (cellIndex: number, periodMs: number): number => {
  const fraction = (cellIndex * GOLDEN) % 1;
  return Math.round(fraction * periodMs * 2);
};

export const idlePlanFor = (themeId: ThemeId, species: SpeciesKey, role: CritterRole, cellIndex: number): IdlePlan => {
  const motion = motionFor(themeId, species, role);
  return { ...motion, phaseMs: phaseFor(cellIndex, motion.periodMs) };
};

/** Brightness changes per second for a plan (each full back-and-forth is one flash). */
export const flashesPerSecond = (plan: IdlePlan): number => (plan.glow ? 1000 / (plan.periodMs * 2) : 0);
