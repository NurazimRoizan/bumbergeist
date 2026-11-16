import { BoxGeometry, MeshStandardMaterial } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { assetKey, cachedAssetCount, disposeThemeAssets, getCritterAssets } from './assetCache';
import type { AssetBuilder } from './assetCache';

const builder = (): AssetBuilder =>
  vi.fn(() => ({ geometries: [new BoxGeometry(1, 1, 1)], materials: [new MeshStandardMaterial()], model: null }));

afterEach(() => {
  disposeThemeAssets('spooky-dark');
  disposeThemeAssets('bath-light');
});

describe('critter asset cache', () => {
  it('builds once per key and returns the same object after that', () => {
    const build = builder();
    const a = getCritterAssets('spooky-dark', 'PLAYER', 'mother', build);
    const b = getCritterAssets('spooky-dark', 'PLAYER', 'mother', build);
    expect(b).toBe(a);
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('keeps different themes, species and roles apart', () => {
    const build = builder();
    const base = getCritterAssets('spooky-dark', 'PLAYER', 'mother', build);
    expect(getCritterAssets('bath-light', 'PLAYER', 'mother', build)).not.toBe(base);
    expect(getCritterAssets('spooky-dark', 'ENEMY', 'mother', build)).not.toBe(base);
    expect(getCritterAssets('spooky-dark', 'PLAYER', 'little', build)).not.toBe(base);
    expect(cachedAssetCount()).toBe(4);
  });

  it('disposes one theme and leaves the other alone', () => {
    const build = builder();
    const dark = getCritterAssets('spooky-dark', 'PLAYER', 'mother', build);
    const light = getCritterAssets('bath-light', 'PLAYER', 'mother', build);
    const disposeDark = vi.spyOn(dark.geometries[0] as BoxGeometry, 'dispose');
    const disposeLight = vi.spyOn(light.geometries[0] as BoxGeometry, 'dispose');
    disposeThemeAssets('spooky-dark');
    expect(disposeDark).toHaveBeenCalledTimes(1);
    expect(disposeLight).not.toHaveBeenCalled();
    expect(cachedAssetCount()).toBe(1);
    // after disposal the key is rebuilt on demand
    expect(getCritterAssets('spooky-dark', 'PLAYER', 'mother', build)).not.toBe(dark);
  });

  it('builds keys that cannot collide', () => {
    expect(assetKey('spooky-dark', 'PLAYER', 'mother')).toBe('spooky-dark:PLAYER:mother');
  });
});