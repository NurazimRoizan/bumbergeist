import { BATH_LIGHT, SPOOKY_DARK } from '../../theme/palettes';
import type { Palette } from '../../theme/palettes';
import type { ThemeId } from '../../theme/themes';

/**
 * The colors the arena is drawn with, taken from the two theme palettes (requirement 7.9; the palettes themselves are
 * not changed). The arena always sits on the dark board tiles of the theme (deep indigo, or deep pool blue in Bath
 * Time, decision D18), so species strips are light or bright and the marks drawn on them are dark.
 * `arenaColors.test.ts` checks every pair against WCAG non-text contrast (3:1).
 */

export type GlyphKind = 'ghost' | 'pumpkin' | 'duck' | 'crab' | 'dot';
export type PatternKind = 'dots' | 'stripes' | 'checks' | 'zigzag';

export interface SpeciesStyle {
  /** The strip. */
  readonly fill: string;
  /** Pattern, shell and glyph outlines drawn on the strip. */
  readonly mark: string;
  /** Glyph fill and glyph accent. */
  readonly glyphFill: string;
  readonly glyphAccent: string;
  readonly pattern: PatternKind;
  readonly glyph: GlyphKind;
}

export interface ArenaColors {
  readonly background: string;
  readonly tile: string;
  /** A free cell that still holds a dead individual's code (D-J). */
  readonly corpse: string;
  readonly corpseMark: string;
  readonly label: string;
  /** The ring round the cell that runs now: a bright ring inside a dark one, so one of them always shows. */
  readonly pcOuter: string;
  readonly pcInner: string;
  /** The glow round the individual in control. */
  readonly control: string;
  readonly cursor: string;
  /** Effects: kill and removal bursts, claim sparkles. */
  readonly effectHit: string;
  readonly effectMake: string;
  readonly species: readonly SpeciesStyle[];
}

const PATTERNS: readonly PatternKind[] = ['dots', 'stripes', 'checks', 'zigzag'];

/**
 * `dark` is the darkest color of the theme: the board grout in Spooky Toybox, the ink in Bath Time (its grout is a
 * mid blue, too light for marks on a duck-yellow strip).
 */
const build = (p: Palette, dark: string, bright: string, glyphs: readonly [GlyphKind, GlyphKind], extraFills: readonly [string, string], labelInk: string): ArenaColors => ({
  background: p.grout,
  tile: p.tile,
  corpse: p.tileAlt,
  corpseMark: labelInk,
  label: labelInk,
  pcOuter: dark,
  pcInner: p.peek,
  control: p.peek,
  // The keyboard cursor: the brightest color, so it differs from the yellow running-cell ring.
  cursor: bright,
  effectHit: p.danger,
  effectMake: p.peek,
  species: [
    { fill: p.playerBody, mark: dark, glyphFill: p.player, glyphAccent: p.playerAccent, pattern: PATTERNS[0], glyph: glyphs[0] },
    { fill: p.enemy, mark: dark, glyphFill: p.enemyBody, glyphAccent: p.enemyAccent, pattern: PATTERNS[1], glyph: glyphs[1] },
    { fill: extraFills[0], mark: dark, glyphFill: extraFills[0], glyphAccent: p.ink, pattern: PATTERNS[2], glyph: 'dot' },
    { fill: extraFills[1], mark: dark, glyphFill: extraFills[1], glyphAccent: p.ink, pattern: PATTERNS[3], glyph: 'dot' },
  ],
});

export const ARENA_COLORS: Readonly<Record<ThemeId, ArenaColors>> = {
  'spooky-dark': build(SPOOKY_DARK, SPOOKY_DARK.grout, SPOOKY_DARK.ink, ['ghost', 'pumpkin'], [SPOOKY_DARK.catMake, SPOOKY_DARK.catMove], SPOOKY_DARK.inkSoft),
  // Bath Time: the page is light, but the arena box is the pool blue board, so its labels are white.
  'bath-light': build(BATH_LIGHT, BATH_LIGHT.ink, BATH_LIGHT.surface, ['duck', 'crab'], [BATH_LIGHT.catMake, BATH_LIGHT.catMove], BATH_LIGHT.surface),
};

export const arenaColors = (themeId: ThemeId): ArenaColors => ARENA_COLORS[themeId];
