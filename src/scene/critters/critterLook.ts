import { THEMES } from '../../ui/theme/themes';
import type { ThemeId } from '../../ui/theme/themes';

/** The colors a character is built from, taken from the theme palette (plus one pure white for eye highlights). */
export interface CritterLook {
  readonly player: string;
  readonly playerBody: string;
  readonly playerAccent: string;
  readonly enemy: string;
  readonly enemyBody: string;
  readonly enemyAccent: string;
  /** A dark color for eyes and mouths: the page color in dark mode, the ink in light mode. */
  readonly eye: string;
  /** The warm carved-face glow (the palette's lamp yellow). */
  readonly glow: string;
  readonly white: string;
  /** Pale water blue for ripples. */
  readonly water: string;
  /** Two stone grays for the crabs' sea-rock joints (art constants, not theme colors). */
  readonly rock: string;
  readonly rockDark: string;
  /** Seashell pink for the light-mode shield (an art constant). */
  readonly shell: string;
  /** Autumn-leaf brown for the pumpkin's shield (an art constant). */
  readonly leaf: string;
}

export const critterLook = (themeId: ThemeId): CritterLook => {
  const theme = THEMES[themeId];
  const p = theme.palette;
  return {
    player: p.player,
    playerBody: p.playerBody,
    playerAccent: p.playerAccent,
    enemy: p.enemy,
    enemyBody: p.enemyBody,
    enemyAccent: p.enemyAccent,
    eye: theme.mode === 'dark' ? p.canvas : p.ink,
    glow: p.peek,
    white: '#FFFFFF',
    water: p.sceneBackground,
    rock: '#B4C2CF',
    rockDark: '#8197AB',
    shell: '#F6B3C6',
    leaf: '#8B5A33',
  };
};