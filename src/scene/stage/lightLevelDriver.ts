import { animate } from 'animejs';
import { LIGHT_LEVEL_SCALE } from '../../store/lightLevel';
import type { LightLevel } from '../../store/lightLevel';
import { STAGE_TWEEN_MS } from './stageController';
import type { StageController } from './stageController';

/** Runs `onUpdate(t)` for t from 0 to 1 over `ms` and returns a function that stops it. */
export type TweenRunner = (ms: number, onUpdate: (t: number) => void) => () => void;

/** The real runner: an anime.js tween of a plain number, no React state. */
export const animeTween: TweenRunner = (ms, onUpdate) => {
  const progress = { t: 0 };
  const animation = animate(progress, { t: [0, 1], duration: ms, ease: 'inOutQuad', onUpdate: () => onUpdate(progress.t) });
  return () => void animation.cancel();
};

export interface LightLevelDriver {
  /**
   * Makes the scene's fill light follow `level` (home-and-settings requirement 9.3). With `animate` it blends over the
   * same 350 ms as a theme change; without it (reduced motion) it jumps. It writes to the lights by ref through the
   * stage controller and never touches React.
   */
  set(level: LightLevel, animate: boolean): void;
  dispose(): void;
}

/**
 * Drives the light level through the stage controller. The factor is part of the controller's targets, so a level
 * change during a theme change (or the other way round) ends at `theme value x factor`: if a blend is already running
 * it is only re-aimed, and it never fights another blend for the lights (`epoch` tells it that one took over).
 */
export function createLightLevelDriver(controller: StageController, runTween: TweenRunner = animeTween): LightLevelDriver {
  let stopTween: (() => void) | null = null;

  const cancelOwn = (): void => {
    stopTween?.();
    stopTween = null;
  };

  return {
    set(level, animateIt) {
      controller.setLightScale(LIGHT_LEVEL_SCALE[level]);
      if (!animateIt) {
        cancelOwn();
        controller.snapTo(controller.currentTheme());
        return;
      }
      if (controller.isBlending()) return; // the running blend now ends at the new target
      controller.begin(controller.currentTheme());
      const mine = controller.epoch();
      stopTween = runTween(STAGE_TWEEN_MS, (t) => {
        if (controller.epoch() !== mine) {
          cancelOwn(); // a theme change took over the lights
          return;
        }
        controller.apply(t);
      });
    },
    dispose: cancelOwn,
  };
}
