import type { StageController } from './stageController';

/**
 * The tile fader of the mounted board, for `ThemeTransition`. It has the same shape as the stage controller:
 * `begin(theme)` remembers the current colors and the target ones, `apply(t)` writes the blend and `snapTo(theme)` jumps.
 * Null when no board is mounted.
 */
export type TileController = Pick<StageController, 'begin' | 'apply' | 'snapTo'>;

let active: TileController | null = null;

export const getTileController = (): TileController | null => active;

/** Registers the mounted board. To unregister, pass `null` and the controller being removed (a newer one is kept). */
export const setTileController = (controller: TileController | null, removing?: TileController): void => {
  if (controller === null && removing !== undefined && active !== removing) return;
  active = controller;
};