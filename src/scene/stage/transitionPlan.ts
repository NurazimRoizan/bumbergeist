/**
 * Timing of the one coordinated theme change (themed-scene-fx design section 8). Pure numbers and curves, so the phases are
 * testable and `ThemeTransition` only has to apply them. Times are milliseconds from the moment of the switch.
 *
 * | what                                   | from | for  |
 * | critters shrink (themed-critters swap) |    0 |  160 |
 * | old props and frame squash down        |  100 |   60 |
 * | midpoint: `sceneThemeId` flips         |  160 |    0 |
 * | stage tween (lights, fog) and tile fade|  100 |  350 |
 * | new props and frame pop up             |  160 |  200 |
 * | critters grow in the new models        |  260 |  190 |
 * | particles fade out, then new ones in   |    0 |  450 |
 */
export const SHRINK_MS = 160;
/** The scene theme flips here (the creatures have just finished shrinking). */
export const MIDPOINT_MS = SHRINK_MS;
export const STAGE_START_MS = 100;
export const STAGE_MS = 350;
export const GROW_START_MS = 260;
export const GROW_MS = 190;
export const TOTAL_MS = 450;

/** Props and frame are squashed along y (never to exactly 0, so nothing degenerates). */
export const MIN_POP_SCALE = 0.01;
const OUT_START_MS = 100;
const OUT_MS = MIDPOINT_MS - OUT_START_MS;
const IN_MS = 200;

export const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** How far (0 to 1) a phase that starts at `start` and lasts `duration` has got at time `ms`. A zero duration is a step. */
export const phaseProgress = (ms: number, start: number, duration: number): number =>
  duration <= 0 ? (ms >= start ? 1 : 0) : clamp01((ms - start) / duration);

export const easeInOutSine = (t: number): number => -(Math.cos(Math.PI * t) - 1) / 2;

/** A small overshoot at the end, like anime.js `outBack`. */
export const easeOutBack = (t: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};

export interface TransitionFrame {
  /** Eased progress (0 to 1) of the lights, fog and tile colors. */
  readonly stage: number;
  /** Scale of the OLD theme's props and frame (1 down to the minimum, finished at the midpoint). */
  readonly outgoing: number;
  /** Scale of the NEW theme's props and frame (the minimum until the midpoint, then up with a little overshoot to 1). */
  readonly incoming: number;
  /** Strength of the ambient particles: fading out until the midpoint, then in. 0 to 1. */
  readonly particles: number;
  /** True from the moment the creatures should start growing in. */
  readonly grow: boolean;
  /** True when the whole transition is over. */
  readonly done: boolean;
}

/** Everything that depends only on the clock, at time `ms`. */
export const transitionFrame = (ms: number): TransitionFrame => {
  const out = easeInOutSine(phaseProgress(ms, OUT_START_MS, OUT_MS));
  const incoming = easeOutBack(phaseProgress(ms, MIDPOINT_MS, IN_MS));
  const particles = ms < MIDPOINT_MS ? 1 - phaseProgress(ms, 0, SHRINK_MS) : phaseProgress(ms, MIDPOINT_MS, TOTAL_MS - MIDPOINT_MS);
  return {
    stage: easeInOutSine(phaseProgress(ms, STAGE_START_MS, STAGE_MS)),
    outgoing: Math.max(MIN_POP_SCALE, 1 - out),
    incoming: Math.max(MIN_POP_SCALE, ms < MIDPOINT_MS ? 0 : incoming),
    particles,
    grow: ms >= GROW_START_MS,
    done: ms >= TOTAL_MS,
  };
};
