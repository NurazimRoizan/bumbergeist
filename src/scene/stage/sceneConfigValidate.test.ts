import { describe, expect, it } from 'vitest';
import { THEMES } from '../../ui/theme/themes';
import { SCENE_CONFIGS } from './sceneConfig';
import type { SceneThemeConfig } from './sceneConfig';
import { validateSceneConfig } from './sceneConfigValidate';

const dark = SCENE_CONFIGS['spooky-dark'];
const light = SCENE_CONFIGS['bath-light'];

const withChanges = (base: SceneThemeConfig, changes: Partial<SceneThemeConfig>): SceneThemeConfig => ({
  ...base,
  ...changes,
});

describe('scene configs', () => {
  it('are the ones the theme registry exposes', () => {
    expect(THEMES['spooky-dark'].scene).toBe(dark);
    expect(THEMES['bath-light'].scene).toBe(light);
  });

  it('are valid for both themes', () => {
    expect(validateSceneConfig(dark)).toEqual([]);
    expect(validateSceneConfig(light)).toEqual([]);
  });

  it('keep dark moonlit with a rim light and light sunny with none', () => {
    expect(dark.lights.rim).not.toBeNull();
    expect(light.lights.rim).toBeNull();
    expect(light.lights.hemisphere.intensity + light.lights.ambient.intensity).toBeGreaterThan(dark.lights.hemisphere.intensity + dark.lights.ambient.intensity);
  });

  it('use BOO! for the dark bonk label and BONK! for the light one (decision D15)', () => {
    expect(dark.cues.labels.BONK.text).toBe('BOO!');
    expect(light.cues.labels.BONK.text).toBe('BONK!');
  });
});

describe('validateSceneConfig', () => {
  it('rejects fog whose far is not beyond near', () => {
    expect(validateSceneConfig(withChanges(dark, { fog: { near: 10, far: 10 } })).join()).toMatch(/fog/);
  });

  it('rejects a negative light intensity', () => {
    const bad = withChanges(dark, {
      lights: { ...dark.lights, key: { ...dark.lights.key, intensity: -1 } },
    });
    expect(validateSceneConfig(bad).join()).toMatch(/lights\.key\.intensity/);
  });

  it('rejects a color that is not #RRGGBB', () => {
    const bad = withChanges(dark, { frame: { ...dark.frame, color: 'orange' } });
    expect(validateSceneConfig(bad).join()).toMatch(/frame\.color/);
  });

  it('rejects more particles than the cap', () => {
    const bad = withChanges(dark, {
      particles: [{ kind: 'fireflies', count: 41, color: '#FFFFFF', size: 0.1, opacity: 1 }],
    });
    expect(validateSceneConfig(bad).join()).toMatch(/particles: 41/);
  });

  it('rejects a fractional or negative particle count', () => {
    const bad = withChanges(dark, {
      particles: [{ kind: 'fireflies', count: -2, color: '#FFFFFF', size: 0.1, opacity: 1 }],
    });
    expect(validateSceneConfig(bad).join()).toMatch(/count/);
  });

  it('rejects too few or too many props', () => {
    expect(validateSceneConfig(withChanges(dark, { props: dark.props.slice(0, 5) })).join()).toMatch(/props: 5/);
    const many = Array.from({ length: 11 }, () => dark.props[0]);
    expect(validateSceneConfig(withChanges(dark, { props: many })).join()).toMatch(/props: 11/);
  });

  it('rejects a roughness outside 0..1', () => {
    const bad = withChanges(light, { tiles: { ...light.tiles, roughness: 1.5 } });
    expect(validateSceneConfig(bad).join()).toMatch(/tiles\.roughness/);
  });

  it('rejects a ring whose outer radius is not larger than its inner radius', () => {
    const bad = withChanges(light, { cues: { ...light.cues, ring: { ...light.cues.ring, outerRadius: 0.2 } } });
    expect(validateSceneConfig(bad).join()).toMatch(/cues\.ring/);
  });

  it('rejects empty confetti lists', () => {
    const bad = withChanges(light, { confetti: { kinds: [], colors: [] } });
    const text = validateSceneConfig(bad).join();
    expect(text).toMatch(/confetti\.kinds/);
    expect(text).toMatch(/confetti\.colors/);
  });
});
