/**
 * The theme registry: the single place that defines both themes. Pure data with no React,
 * Three.js or store imports, so it can be unit tested in Vitest's node environment.
 *
 * Decisions this file encodes (see .kiro/specs/theme-foundation/requirements.md):
 *  - D2 two themes; D3 species per theme; D4 the duck stays yellow; D11 dark is the default.
 */
import { BATH_LIGHT, SPOOKY_DARK } from './palettes';
import type { Palette } from './palettes';
import { SCENE_CONFIGS } from '../../scene/stage/sceneConfig';
import type { SceneThemeConfig } from '../../scene/stage/sceneConfig';

export type { SceneThemeConfig };
export type ThemeId = 'spooky-dark' | 'bath-light';
export type ThemeMode = 'dark' | 'light';
export type SpeciesKey = 'PLAYER' | 'ENEMY';

export const THEME_IDS: readonly ThemeId[] = ['spooky-dark', 'bath-light'];
/** Decision D11: the game starts in dark mode unless the player saved a choice. */
export const DEFAULT_THEME_ID: ThemeId = 'spooky-dark';

export const isThemeId = (value: unknown): value is ThemeId =>
  typeof value === 'string' && (THEME_IDS as readonly string[]).includes(value);

export interface SpeciesDisplay {
  /** Plural player-facing name, e.g. "Ghosts". */
  readonly name: string;
  /** Lower-case singular, e.g. "ghost". */
  readonly singular: string;
  /** The big head segment, for screen readers and captions, e.g. "mother ghost". */
  readonly mother: string;
  /** A body segment, e.g. "little ghost". */
  readonly child: string;
}

/** Filled in by the themed-audio spec. An empty object satisfies it until then. */
export interface AudioThemeConfig {
  readonly [key: string]: never;
}

export interface ThemeDefinition {
  readonly id: ThemeId;
  readonly mode: ThemeMode;
  /** Short friendly label, e.g. "Spooky night". */
  readonly label: string;
  readonly palette: Palette;
  readonly species: Readonly<Record<SpeciesKey, SpeciesDisplay>>;
  readonly scene: SceneThemeConfig;
  readonly audio: AudioThemeConfig;
}

export const THEMES: Readonly<Record<ThemeId, ThemeDefinition>> = {
  'spooky-dark': {
    id: 'spooky-dark',
    mode: 'dark',
    label: 'Spooky night',
    palette: SPOOKY_DARK,
    species: {
      PLAYER: { name: 'Ghosts', singular: 'ghost', mother: 'mother ghost', child: 'little ghost' },
      ENEMY: {
        name: 'Pumpkins',
        singular: 'pumpkin',
        mother: "mother jack-o'-lantern",
        child: "little jack-o'-lantern",
      },
    },
    scene: SCENE_CONFIGS['spooky-dark'],
    audio: {},
  },
  'bath-light': {
    id: 'bath-light',
    mode: 'light',
    label: 'Bath time',
    palette: BATH_LIGHT,
    species: {
      PLAYER: { name: 'Ducks', singular: 'duck', mother: 'mama duck', child: 'duckling' },
      ENEMY: { name: 'Crabs', singular: 'crab', mother: 'mama crab', child: 'baby crab' },
    },
    scene: SCENE_CONFIGS['bath-light'],
    audio: {},
  },
};

/** The player-facing plural name of a species in a theme, e.g. `speciesName('bath-light', 'ENEMY')` is "Crabs". */
export const speciesName = (themeId: ThemeId, species: SpeciesKey): string =>
  THEMES[themeId].species[species].name;
