import type { StageController } from './stageController';

/**
 * The controller of the mounted stage, for `ThemeTransition` (task 6.2): it calls `begin(theme)` and then `apply(t)`
 * from its own progress object so the stage, tiles, frame and props cannot desync. Null when no stage is mounted.
 */
let active: StageController | null = null;

export const getStageController = (): StageController | null => active;

/** Registers the mounted stage. To unregister, pass `null` and the controller being removed (a newer one is kept). */
export const setStageController = (controller: StageController | null, removing?: StageController): void => {
  if (controller === null && removing !== undefined && active !== removing) return;
  active = controller;
};
