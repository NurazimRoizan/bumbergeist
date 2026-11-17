import { describe, expect, it } from 'vitest';
import { SCENE_CONFIGS } from './sceneConfig';
import type { SceneThemeKey } from './sceneConfig';
import {
  FRAME_FOOTPRINT,
  FRONT_KEEP_OUT_Z,
  LANDSCAPE_MAX_BACK_Z,
  LANDSCAPE_MAX_X,
  MIN_GAP,
  footprintsClear,
  propsLayout,
  SLOT_SIZE_TOLERANCE,
  slotCount,
} from './propsLayout';

const THEMES: readonly SceneThemeKey[] = ['spooky-dark', 'bath-light'];

describe.each(THEMES)('propsLayout (%s)', (theme) => {
  const placements = propsLayout(theme);

  it('has 6 to 10 props and one slot per configured prop', () => {
    expect(placements.length).toBeGreaterThanOrEqual(6);
    expect(placements.length).toBeLessThanOrEqual(10);
    expect(slotCount()).toBe(SCENE_CONFIGS[theme].props.length);
  });

  it('keeps the configured kinds and scales', () => {
    placements.forEach((p, i) => {
      expect(p.kind).toBe(SCENE_CONFIGS[theme].props[i].kind);
      expect(p.scale).toBe(SCENE_CONFIGS[theme].props[i].scale);
    });
  });

  it('stands outside the board frame', () => {
    for (const p of placements) expect(footprintsClear(p, FRAME_FOOTPRINT, MIN_GAP)).toBe(true);
  });

  it('keeps props apart from each other', () => {
    placements.forEach((a, i) => {
      placements.slice(i + 1).forEach((b) => expect(footprintsClear(a, b, MIN_GAP)).toBe(true));
    });
  });

  it('leaves the front keep-out band empty', () => {
    for (const p of placements) expect(p.z + p.hz).toBeLessThanOrEqual(FRONT_KEEP_OUT_Z);
  });

  it('stays inside the landscape view', () => {
    for (const p of placements) {
      expect(Math.abs(p.x) + p.hx).toBeLessThanOrEqual(LANDSCAPE_MAX_X);
      expect(p.z - p.hz).toBeGreaterThanOrEqual(LANDSCAPE_MAX_BACK_Z);
    }
  });
});

describe('propsLayout shared slots', () => {
  const dark = propsLayout('spooky-dark');
  const light = propsLayout('bath-light');

  it('puts both themes in the same places', () => {
    expect(light.length).toBe(dark.length);
    light.forEach((p, i) => {
      expect([p.x, p.z, p.rotationY]).toEqual([dark[i].x, dark[i].z, dark[i].rotationY]);
    });
  });

  it('pairs props of similar size, so either design can be swapped without moving anything', () => {
    light.forEach((p, i) => {
      expect(Math.abs(p.localHx - dark[i].localHx)).toBeLessThanOrEqual(SLOT_SIZE_TOLERANCE);
      expect(Math.abs(p.localHz - dark[i].localHz)).toBeLessThanOrEqual(SLOT_SIZE_TOLERANCE);
    });
  });
});