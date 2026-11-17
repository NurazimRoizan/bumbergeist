import type { ThemeId } from '../../ui/theme/themes';

/**
 * The groups of props and frame pieces of each theme, so `ThemeTransition` can squash the old theme's away and pop the
 * new theme's up (themed-scene-fx design section 4). They are squashed along y only: a uniform scale would sweep them
 * across the board toward its center. Scale is only ever written by ref, never through React props.
 */
export interface Squashable {
  readonly scale: { y: number; set(x: number, y: number, z: number): unknown };
}

const groups = new Map<ThemeId, Set<Squashable>>();

/** Registers a group for a theme; returns the function that removes it again. */
export const registerThemeGroup = (themeId: ThemeId, object: Squashable): (() => void) => {
  const set = groups.get(themeId) ?? new Set<Squashable>();
  set.add(object);
  groups.set(themeId, set);
  return () => {
    set.delete(object);
  };
};

/** Sets the height scale of every group of a theme (1 = normal). */
export const squashThemeGroups = (themeId: ThemeId, scaleY: number): void => {
  for (const object of groups.get(themeId) ?? []) object.scale.set(1, scaleY, 1);
};

/** The height scale the theme's groups have now (the smallest one, or 1 when there are none). */
export const themeGroupScale = (themeId: ThemeId): number => {
  let scale = 1;
  for (const object of groups.get(themeId) ?? []) scale = Math.min(scale, object.scale.y);
  return scale;
};