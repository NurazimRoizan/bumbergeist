/**
 * Color palettes for the two themes. Pure data: no React, Three.js or store imports.
 * Values are proposals tuned in the browser; the contrast tests (palettes.contrast.test.ts)
 * are the gate, not the hex values themselves.
 */

export interface Palette {
  // page and surfaces
  readonly canvas: string;
  readonly surface: string;
  readonly surface2: string;
  readonly surface3: string;
  readonly ink: string;
  readonly inkSoft: string;
  readonly border: string;
  readonly focus: string;
  // accents
  readonly go: string;
  readonly danger: string;
  readonly peek: string;
  readonly lock: string;
  // species
  readonly player: string;
  readonly playerBody: string;
  readonly playerAccent: string;
  readonly enemy: string;
  readonly enemyBody: string;
  readonly enemyAccent: string;
  // board and scene
  readonly tile: string;
  readonly tileAlt: string;
  readonly grout: string;
  readonly reachPlayer: string;
  readonly reachEnemy: string;
  readonly sceneBackground: string;
  readonly sceneFog: string;
  // sticker families
  readonly catSee: string;
  readonly catHit: string;
  readonly catMove: string;
  readonly catMake: string;
  readonly catProtect: string;
}

export type PaletteKey = keyof Palette;

/** Compile-time exhaustive list of palette keys: adding a key to `Palette` fails here until listed. */
const PALETTE_KEY_SET: Record<PaletteKey, true> = {
  canvas: true,
  surface: true,
  surface2: true,
  surface3: true,
  ink: true,
  inkSoft: true,
  border: true,
  focus: true,
  go: true,
  danger: true,
  peek: true,
  lock: true,
  player: true,
  playerBody: true,
  playerAccent: true,
  enemy: true,
  enemyBody: true,
  enemyAccent: true,
  tile: true,
  tileAlt: true,
  grout: true,
  reachPlayer: true,
  reachEnemy: true,
  sceneBackground: true,
  sceneFog: true,
  catSee: true,
  catHit: true,
  catMove: true,
  catMake: true,
  catProtect: true,
};

export const PALETTE_KEYS: readonly PaletteKey[] = Object.keys(PALETTE_KEY_SET) as PaletteKey[];

/** Dark mode: Spooky Toybox. Deep indigo with warm pumpkin and moonlit blue accents. */
export const SPOOKY_DARK: Palette = {
  canvas: '#15112B',
  surface: '#221A42',
  surface2: '#2D2354',
  surface3: '#3A2E68',
  ink: '#F4EEFF',
  inkSoft: '#B9AEE0',
  border: '#7C6BD6',
  focus: '#FFD166',
  go: '#7CF5B0',
  danger: '#FF6B8A',
  peek: '#FFE066',
  lock: '#FF5C93',
  player: '#D6F3FF',
  playerBody: '#9ED8F5',
  playerAccent: '#FFB3D1',
  enemy: '#FF8A1F',
  enemyBody: '#E8650A',
  enemyAccent: '#7BD389',
  tile: '#2C2354',
  tileAlt: '#3C3072',
  grout: '#120E28',
  reachPlayer: '#3B5C8C',
  reachEnemy: '#7A3D2A',
  sceneBackground: '#0F0C22',
  sceneFog: '#1B1538',
  catSee: '#FFE27A',
  catHit: '#FF9EB5',
  catMove: '#8EE3B0',
  catMake: '#C9B6FF',
  catProtect: '#A9D6FF',
};

/**
 * Light mode: Bath Time. Warm cream and sky UI with duck yellow and crab coral accents.
 * The board is deep pool blue (decision D18): a yellow duck and a coral crab are both too
 * close in brightness to pale tiles, but stand out clearly against deep blue.
 */
export const BATH_LIGHT: Palette = {
  canvas: '#FFF8EA',
  surface: '#FFFFFF',
  surface2: '#FDEFD3',
  surface3: '#E6F4FF',
  ink: '#1F2A44',
  inkSoft: '#4A5778',
  border: '#1F2A44',
  focus: '#0B6BCB',
  go: '#2BC17A',
  danger: '#E5484D',
  peek: '#FFD43B',
  lock: '#E5336B',
  player: '#FFD43B',
  playerBody: '#FFC107',
  playerAccent: '#FF8A00',
  enemy: '#FF6B57',
  enemyBody: '#E5483A',
  enemyAccent: '#FFD9C9',
  tile: '#0E3A5C',
  tileAlt: '#164B72',
  grout: '#2E78A6',
  reachPlayer: '#1F7AB0',
  reachEnemy: '#8A3F5E',
  sceneBackground: '#BFE6FF',
  sceneFog: '#E3F4FF',
  catSee: '#FFE27A',
  catHit: '#FF9EB5',
  catMove: '#8EE3B0',
  catMake: '#C9B6FF',
  catProtect: '#A9D6FF',
};
