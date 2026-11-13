import { describe, expect, it } from 'vitest';
import { contrastRatio, relativeLuminance } from './contrast';
import { BATH_LIGHT, PALETTE_KEYS, SPOOKY_DARK } from './palettes';
import { DEFAULT_THEME_ID, THEME_IDS, THEMES, isThemeId, speciesName } from './themes';
import type { ThemeId } from './themes';

describe('theme registry', () => {
  it('defines exactly the two themes, keyed by their own id', () => {
    expect(Object.keys(THEMES).sort()).toEqual(['bath-light', 'spooky-dark']);
    expect([...THEME_IDS].sort()).toEqual(['bath-light', 'spooky-dark']);
    for (const id of THEME_IDS) expect(THEMES[id].id).toBe(id);
  });

  it('pairs spooky-dark with dark mode and bath-light with light mode', () => {
    expect(THEMES['spooky-dark'].mode).toBe('dark');
    expect(THEMES['bath-light'].mode).toBe('light');
  });

  it('defaults to dark (decision D11)', () => {
    expect(DEFAULT_THEME_ID).toBe('spooky-dark');
  });

  it('recognises theme ids and rejects everything else', () => {
    expect(isThemeId('spooky-dark')).toBe(true);
    expect(isThemeId('bath-light')).toBe(true);
    for (const bad of ['', 'dark', 'light', 'Spooky-Dark', null, undefined, 3, {}]) {
      expect(isThemeId(bad), String(bad)).toBe(false);
    }
  });
});

describe('palettes', () => {
  it('give both themes exactly the same keys', () => {
    expect(Object.keys(SPOOKY_DARK).sort()).toEqual([...PALETTE_KEYS].sort());
    expect(Object.keys(BATH_LIGHT).sort()).toEqual([...PALETTE_KEYS].sort());
  });

  it('use six-digit hex colors only', () => {
    for (const [name, palette] of [['spooky-dark', SPOOKY_DARK], ['bath-light', BATH_LIGHT]] as const) {
      for (const key of PALETTE_KEYS) {
        expect(palette[key], `${name}.${key}`).toMatch(/^#[0-9A-Fa-f]{6}$/);
      }
    }
  });

  it('keep the player and enemy head colors at least 1.5:1 apart in luminance (requirement 7.2)', () => {
    for (const id of THEME_IDS) {
      const { player, enemy } = THEMES[id].palette;
      const ratio = contrastRatio(player, enemy);
      expect(ratio, id).toBeGreaterThanOrEqual(1.5);
    }
  });

  it('keep the duck yellow (decision D4): red is high, green is high, blue is low', () => {
    const duck = BATH_LIGHT.player;
    const r = parseInt(duck.slice(1, 3), 16);
    const g = parseInt(duck.slice(3, 5), 16);
    const b = parseInt(duck.slice(5, 7), 16);
    expect(r).toBeGreaterThan(200);
    expect(g).toBeGreaterThan(180);
    expect(b).toBeLessThan(100);
  });

  it('make dark mode darker than light mode', () => {
    expect(relativeLuminance(SPOOKY_DARK.canvas)).toBeLessThan(relativeLuminance(BATH_LIGHT.canvas));
  });
});

describe('speciesName', () => {
  it('returns the four expected names (requirement 1.6)', () => {
    expect(speciesName('spooky-dark', 'PLAYER')).toBe('Ghosts');
    expect(speciesName('spooky-dark', 'ENEMY')).toBe('Pumpkins');
    expect(speciesName('bath-light', 'PLAYER')).toBe('Ducks');
    expect(speciesName('bath-light', 'ENEMY')).toBe('Crabs');
  });

  it('never mentions the retired species names', () => {
    const retired = /blob|spike/i;
    for (const id of THEME_IDS) {
      for (const species of ['PLAYER', 'ENEMY'] as const) {
        const display = THEMES[id].species[species];
        for (const text of Object.values(display)) expect(text).not.toMatch(retired);
      }
    }
  });

  it('gives every species a non-empty singular, mother and child description', () => {
    for (const id of THEME_IDS as readonly ThemeId[]) {
      for (const species of ['PLAYER', 'ENEMY'] as const) {
        const display = THEMES[id].species[species];
        expect(display.singular.length).toBeGreaterThan(0);
        expect(display.mother.length).toBeGreaterThan(0);
        expect(display.child.length).toBeGreaterThan(0);
      }
    }
  });
});
