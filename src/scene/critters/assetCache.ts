import type { BufferGeometry, Material } from 'three';
import type { SpeciesKey, ThemeId } from '../../ui/theme/themes';
import type { CritterRole } from './critterSpec';
import type { ModelAssets } from './modelTypes';

/** The shared, cached resources of one character role: built once, used by every segment of that kind. */
export interface CritterAssets {
  readonly geometries: readonly BufferGeometry[];
  readonly materials: readonly Material[];
  /** What the renderer draws, or null while this character has no built model (the placeholder boxes are used). */
  readonly model: ModelAssets | null;
}

export type AssetBuilder = (themeId: ThemeId, species: SpeciesKey, role: CritterRole) => CritterAssets;

const cache = new Map<string, CritterAssets>();

export const assetKey = (themeId: ThemeId, species: SpeciesKey, role: CritterRole): string => `${themeId}:${species}:${role}`;

/**
 * Returns the cached assets for `(theme, species, role)`, building them with `build` the first time.
 * Segments must NOT dispose what they get from here (use `dispose={null}` on primitives that reference it).
 */
export const getCritterAssets = (themeId: ThemeId, species: SpeciesKey, role: CritterRole, build: AssetBuilder): CritterAssets => {
  const key = assetKey(themeId, species, role);
  const existing = cache.get(key);
  if (existing) return existing;
  const assets = build(themeId, species, role);
  cache.set(key, assets);
  return assets;
};

/** Disposes and forgets every cached asset of one theme. For tests and future use; not called on a theme switch. */
export const disposeThemeAssets = (themeId: ThemeId): void => {
  const prefix = `${themeId}:`;
  for (const [key, assets] of cache) {
    if (!key.startsWith(prefix)) continue;
    for (const geometry of assets.geometries) geometry.dispose();
    for (const material of assets.materials) material.dispose();
    cache.delete(key);
  }
};

/** How many entries are cached (for tests). */
export const cachedAssetCount = (): number => cache.size;