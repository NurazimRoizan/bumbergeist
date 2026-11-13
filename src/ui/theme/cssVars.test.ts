import { describe, expect, it } from 'vitest';
import { CSS_VAR_NAMES, cssVarName, kebabCase, paletteToCssVars } from './cssVars';
import { BATH_LIGHT, PALETTE_KEYS, SPOOKY_DARK } from './palettes';

describe('kebabCase', () => {
  it('converts camelCase to kebab-case', () => {
    expect(kebabCase('playerBody')).toBe('player-body');
    expect(kebabCase('sceneBackground')).toBe('scene-background');
    expect(kebabCase('catSee')).toBe('cat-see');
  });

  it('leaves lower-case names and digits alone', () => {
    expect(kebabCase('canvas')).toBe('canvas');
    expect(kebabCase('surface2')).toBe('surface2');
  });
});

describe('cssVarName', () => {
  it('prefixes with --color-', () => {
    expect(cssVarName('ink')).toBe('--color-ink');
    expect(cssVarName('inkSoft')).toBe('--color-ink-soft');
    expect(cssVarName('enemyAccent')).toBe('--color-enemy-accent');
  });
});

describe('paletteToCssVars', () => {
  it('produces exactly one variable per palette key', () => {
    for (const palette of [SPOOKY_DARK, BATH_LIGHT]) {
      const vars = paletteToCssVars(palette);
      expect(Object.keys(vars)).toHaveLength(PALETTE_KEYS.length);
    }
  });

  it('uses unique variable names', () => {
    expect(new Set(CSS_VAR_NAMES).size).toBe(CSS_VAR_NAMES.length);
  });

  it('maps each key to its own color', () => {
    const vars = paletteToCssVars(BATH_LIGHT);
    expect(vars['--color-player']).toBe(BATH_LIGHT.player);
    expect(vars['--color-player-body']).toBe(BATH_LIGHT.playerBody);
    expect(vars['--color-scene-fog']).toBe(BATH_LIGHT.sceneFog);
  });

  it('gives both themes the same variable names and different values', () => {
    const dark = paletteToCssVars(SPOOKY_DARK);
    const light = paletteToCssVars(BATH_LIGHT);
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
    expect(dark['--color-canvas']).not.toBe(light['--color-canvas']);
  });

  it('only emits names that start with --color-', () => {
    for (const name of Object.keys(paletteToCssVars(SPOOKY_DARK))) expect(name.startsWith('--color-')).toBe(true);
  });
});
