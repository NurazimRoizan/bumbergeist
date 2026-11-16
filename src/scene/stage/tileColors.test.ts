import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../../ui/theme/contrast';
import { THEME_IDS, THEMES } from '../../ui/theme/themes';
import { isAltTile, tileBaseColor, tileColor } from './tileColors';

describe('checker pattern', () => {
  it('alternates along a row and down a column, and the first cell is the plain tile', () => {
    expect(isAltTile(0)).toBe(false);
    expect(isAltTile(1)).toBe(true);
    expect(isAltTile(2)).toBe(false);
    expect(isAltTile(8)).toBe(true); // next row starts opposite
    expect(isAltTile(9)).toBe(false);
  });

  it('uses both palette colors equally often', () => {
    const palette = THEMES['spooky-dark'].palette;
    const colors = Array.from({ length: 64 }, (_, i) => tileBaseColor(palette, i));
    expect(colors.filter((c) => c === palette.tile)).toHaveLength(32);
    expect(colors.filter((c) => c === palette.tileAlt)).toHaveLength(32);
  });
});

describe('tileColor', () => {
  const palette = THEMES['bath-light'].palette;

  it('shows the checker color without a tint', () => {
    expect(tileColor(palette, 0, null)).toBe(palette.tile);
    expect(tileColor(palette, 1, null)).toBe(palette.tileAlt);
  });

  it('shows the species reach tint on every tile in reach', () => {
    expect(tileColor(palette, 0, 'PLAYER')).toBe(palette.reachPlayer);
    expect(tileColor(palette, 1, 'ENEMY')).toBe(palette.reachEnemy);
  });
});

describe('board readability (requirement 3.1)', () => {
  for (const id of THEME_IDS) {
    const { palette } = THEMES[id];
    it(`${id}: alternating tiles differ by at least 1.15:1`, () => {
      expect(contrastRatio(palette.tile, palette.tileAlt)).toBeGreaterThanOrEqual(1.15);
    });
    it(`${id}: tiles differ from the grout by at least 1.3:1`, () => {
      expect(contrastRatio(palette.tile, palette.grout)).toBeGreaterThanOrEqual(1.3);
      expect(contrastRatio(palette.tileAlt, palette.grout)).toBeGreaterThanOrEqual(1.3);
    });
  }
});
