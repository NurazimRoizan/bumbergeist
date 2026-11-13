/**
 * Design tokens: soft, bright, tactile. The same values are mirrored as CSS
 * variables in src/index.css (`:root`); keep both in sync.
 * The 3D scene also reads COLORS (Critter colors, tile tints, badge outlines).
 */
export const COLORS = {
  canvasLight: '#FFF9EF',
  canvasDark: '#121316',
  ink: '#1F2430',
  surface: '#FFFFFF',
  surface2: '#F3EFE6',
  emptyTile: '#E8ECEF',
  player: '#00E5FF',
  playerBody: '#00B8D4',
  enemy: '#FF5252',
  enemyBody: '#FF1744',
  peek: '#FFEA00',
  lock: '#FF0055',
  /** Scene-only tints for tiles within Bonk reach of a Critter's head (sandbox placement aid). */
  reachPlayer: '#BDF3FB',
  reachEnemy: '#FFD0D0',
  /** The "giant green" Play button. */
  go: '#3DDC84',
} as const;

/** Sticker family colors (cards, slots, D-pad accent). */
export const CATEGORY_COLORS = {
  see: '#FFE27A',
  hit: '#FF9EB5',
  move: '#8EE3B0',
  make: '#C9B6FF',
  protect: '#A9D6FF',
} as const;

export const BORDER_WIDTH_PX = 2;
/** Minimum touch target on coarse pointers (iPad / phone); 48 on fine pointers. */
export const MIN_TOUCH_TARGET_PX = 56;

export const SPECIES_NAMES = { PLAYER: 'Blue Blobs', ENEMY: 'Orange Spikes' } as const;
