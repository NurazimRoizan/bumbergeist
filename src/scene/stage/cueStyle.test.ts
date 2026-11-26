import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../../ui/theme/contrast';
import { THEMES as UI_THEMES } from '../../ui/theme/themes';
import { ALLOWED_LABEL_TEXT, ALL_LABELS, MIN_LABEL_CONTRAST, cueStyleOf, labelStyleOf, validateCueStyle } from './cueStyle';
import { SCENE_CONFIGS } from './sceneConfig';
import type { CueStyle, SceneThemeKey } from './sceneConfig';

const THEMES: readonly SceneThemeKey[] = ['spooky-dark', 'bath-light'];

describe.each(THEMES)('cue style (%s)', (theme) => {
  const style = cueStyleOf(theme);

  it('has no problems', () => {
    expect(validateCueStyle(style)).toEqual([]);
  });

  it('styles every label', () => {
    for (const label of ALL_LABELS) {
      const entry = labelStyleOf(theme, label);
      expect(entry.fill).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(entry.stroke).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  it('has a player and an enemy side colour that differ and stand out from the scene background (B5)', () => {
    const { PLAYER, ENEMY } = style.sides;
    expect(PLAYER).not.toBe(ENEMY);
    const background = UI_THEMES[theme].palette.sceneBackground;
    expect(contrastRatio(PLAYER, background)).toBeGreaterThanOrEqual(MIN_LABEL_CONTRAST);
    expect(contrastRatio(ENEMY, background)).toBeGreaterThanOrEqual(MIN_LABEL_CONTRAST);
  });

  it('only uses allowed label text', () => {
    for (const label of ALL_LABELS) expect(ALLOWED_LABEL_TEXT).toContain(labelStyleOf(theme, label).text);
  });

  it('keeps glyph and fill readable', () => {
    for (const label of ALL_LABELS) {
      const { fill, stroke } = labelStyleOf(theme, label);
      expect(contrastRatio(fill, stroke)).toBeGreaterThanOrEqual(MIN_LABEL_CONTRAST);
    }
  });
});

describe('the two themes', () => {
  it('differ only where the design says: BONK word, ring shape, hammer and pop-out kind', () => {
    const dark = cueStyleOf('spooky-dark');
    const light = cueStyleOf('bath-light');
    expect(dark.labels.BONK.text).toBe('BOO!');
    expect(light.labels.BONK.text).toBe('BONK!');
    for (const label of ALL_LABELS.filter((l) => l !== 'BONK')) {
      expect(dark.labels[label].text).toBe(light.labels[label].text);
    }
    expect(dark.ring.shape).not.toBe(light.ring.shape);
    expect(dark.hammer).not.toBe(light.hammer);
    expect(dark.popOut.kind).not.toBe(light.popOut.kind);
  });

  it('uses the same ring size, so the effect covers the same area in both themes', () => {
    expect(SCENE_CONFIGS['spooky-dark'].cues.ring.innerRadius).toBe(SCENE_CONFIGS['bath-light'].cues.ring.innerRadius);
    expect(SCENE_CONFIGS['spooky-dark'].cues.ring.outerRadius).toBe(SCENE_CONFIGS['bath-light'].cues.ring.outerRadius);
  });
});

describe('validateCueStyle', () => {
  const good = cueStyleOf('bath-light');

  it('rejects a label with text outside the allow-list', () => {
    const bad: CueStyle = { ...good, labels: { ...good.labels, BONK: { ...good.labels.BONK, text: 'POW!' } } };
    expect(validateCueStyle(bad).join()).toMatch(/BONK.*not an allowed/);
  });

  it('rejects a label whose glyph cannot be read on its fill', () => {
    const bad: CueStyle = { ...good, labels: { ...good.labels, MISS: { text: '?', fill: '#FFFFFF', stroke: '#F4F4F4' } } };
    expect(validateCueStyle(bad).join()).toMatch(/MISS.*contrast/);
  });

  it('rejects a missing label', () => {
    const { MISS: _omitted, ...rest } = good.labels;
    const bad = { ...good, labels: rest } as unknown as CueStyle;
    expect(validateCueStyle(bad).join()).toMatch(/MISS: missing/);
  });
});
