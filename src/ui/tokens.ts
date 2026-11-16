import { getPalette } from '../store/themeStore';

/**
 * Design tokens. Colors are a live view over the active theme's palette
 * (src/ui/theme/palettes.ts): every property is a getter that reads `getPalette()` when it is
 * accessed, so scene code always gets the current theme's color. Never copy a value into a
 * module-level constant; read `COLORS.x` at the point of use.
 * The stylesheet (src/index.css) gets the same palette as `--color-*` variables.
 */
export const COLORS = {
  get ink(): string {
    return getPalette().ink;
  },
  get surface(): string {
    return getPalette().surface;
  },
  get surface2(): string {
    return getPalette().surface2;
  },
  /** Floor tile color. */
  get tile(): string {
    return getPalette().tile;
  },
  get player(): string {
    return getPalette().player;
  },
  get playerBody(): string {
    return getPalette().playerBody;
  },
  get enemy(): string {
    return getPalette().enemy;
  },
  get enemyBody(): string {
    return getPalette().enemyBody;
  },
  get peek(): string {
    return getPalette().peek;
  },
  get lock(): string {
    return getPalette().lock;
  },
  /** Scene-only tints for tiles within Bonk reach of a Critter's head (sandbox placement aid). */
  get reachPlayer(): string {
    return getPalette().reachPlayer;
  },
  get reachEnemy(): string {
    return getPalette().reachEnemy;
  },
  /** The "giant green" Play button. */
  get go(): string {
    return getPalette().go;
  },
};
export const BORDER_WIDTH_PX = 2;
/** Minimum touch target on coarse pointers (iPad / phone); 48 on fine pointers. */
export const MIN_TOUCH_TARGET_PX = 56;
