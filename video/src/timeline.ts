import { BONUS_FRAMES } from './scenes/bonusClips';

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;

/** Scene lengths in frames at 30 fps. They add up to about 170 seconds; the bonus length comes from its clip trims. */
export const SCENES = {
  intro: 300,
  hook: 180,
  idea: 600,
  match: 480,
  famous: 900,
  modern: 400,
  bonus: BONUS_FRAMES,
  kiro: 870,
  end: 120,
} as const;

export const TOTAL_FRAMES = Object.values(SCENES).reduce((sum, frames) => sum + frames, 0);
