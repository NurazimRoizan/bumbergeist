/**
 * Design tokens for "Playful Tactile Neobrutalism". The same values are
 * mirrored as CSS variables in src/index.css; keep both in sync.
 */
export const COLORS = {
  canvasLight: '#FFFDF7',
  canvasDark: '#121316',
  ink: '#111111',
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
  /** Not in the original palette: the "giant green" Play button. */
  go: '#3DDC84',
} as const;

export const BORDER_WIDTH_PX = 3;
export const SHADOW_OFFSET_PX = 4;
export const SHADOW_PRESSED_OFFSET_PX = 2;
/** Minimum touch target for iPad / mobile. */
export const MIN_TOUCH_TARGET_PX = 64;

export const SPECIES_NAMES = { PLAYER: 'Blue Blobs', ENEMY: 'Orange Spikes' } as const;
