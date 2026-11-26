import { describe, expect, it } from 'vitest';
import { THEME_IDS } from '../ui/theme/themes';
import { ALL_LABELS, ALLOWED_LABEL_TEXT } from './stage/cueStyle';
import { SCENE_CONFIGS } from './stage/sceneConfig';
import { PEEK_LABELS, hammerKey, labelFontPx, labelKey, ringKey } from './labelTextures';

describe('label texture cache keys', () => {
  it('gives every theme and label (and the hammer and ring) its own key', () => {
    const keys = THEME_IDS.flatMap((theme) => [...ALL_LABELS.map((label) => labelKey(theme, label)), hammerKey(theme), ringKey(theme)]);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('gives each side its own key for the Peek labels and the dashed ring its own key', () => {
    const keys = THEME_IDS.flatMap((theme) => [
      ...PEEK_LABELS.flatMap((label) => [labelKey(theme, label, 'PLAYER'), labelKey(theme, label, 'ENEMY')]),
      ringKey(theme),
      ringKey(theme, true),
    ]);
    expect(new Set(keys).size).toBe(keys.length);
    expect(ringKey('bath-light', true)).toBe('bath-light:RING_DASHED');
  });

  it('is stable and readable', () => {
    expect(labelKey('spooky-dark', 'BONK')).toBe('spooky-dark:BONK');
    expect(hammerKey('bath-light')).toBe('bath-light:HAMMER');
  });
});

describe('labelFontPx', () => {
  it('draws short symbols big and long words smaller', () => {
    expect(labelFontPx('!')).toBeGreaterThan(labelFontPx('BONK!'));
    expect(labelFontPx('BONK!')).toBeGreaterThan(labelFontPx('TOO FAR'));
  });

  it('has a size for every allowed text', () => {
    for (const text of ALLOWED_LABEL_TEXT) expect(labelFontPx(text)).toBeGreaterThan(0);
  });
});

describe('cue ring size', () => {
  it('matches the radii EffectPlayer builds the ring with (0.34 / 0.48)', () => {
    for (const theme of THEME_IDS) {
      expect(SCENE_CONFIGS[theme].cues.ring.innerRadius).toBe(0.34);
      expect(SCENE_CONFIGS[theme].cues.ring.outerRadius).toBe(0.48);
    }
  });
});
