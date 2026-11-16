import { ConeGeometry, LatheGeometry } from 'three';
import type { BufferGeometry } from 'three';
import type { SpeciesKey, ThemeId } from '../../../ui/theme/themes';
import type { CritterLook } from '../critterLook';
import { displaceAroundY, place, profilePoints } from './shared';

/**
 * The little shield each mother wears while `SHIELDED` (requirement 3.3). Each one is a single mesh that sits over the
 * top of her and stays small, so the tile behind her stays visible. The model toggles its `visible`; nothing remounts.
 */
export interface ShieldPart {
  readonly geometry: BufferGeometry;
  readonly color: string;
}

/** A hooded bedsheet cap for the ghost: a cone with a wavy rim. */
export const buildBedsheetCap = (look: CritterLook): ShieldPart => {
  const cone = new ConeGeometry(0.36, 0.44, 28, 1);
  displaceAroundY(cone, 7, 0.07, (y) => (y < 0 ? 1 : 0));
  return { geometry: place(cone, { y: 0.93, z: 0.02, rx: -0.12 }), color: look.playerBody };
};

/** A leaf umbrella for the pumpkin: a wide, flat green cone. */
export const buildLeafShield = (look: CritterLook): ShieldPart => ({
  // A small leaf perched on top and tipped back, so the carved face stays visible below it.
  geometry: place(new ConeGeometry(0.3, 0.16, 24, 1), { y: 0.9, z: -0.1, rx: -0.45 }),
  color: look.enemyAccent,
});

/** A ribbed seashell dome (duck: worn on the head; crab: over the shell). */
export const buildSeashell = (look: CritterLook, radius: number, height: number, at: readonly [number, number, number]): ShieldPart => {
  const profile = profilePoints([
    [radius, 0],
    [radius * 0.97, height * 0.35],
    [radius * 0.82, height * 0.7],
    [radius * 0.5, height * 0.93],
    [0, height],
  ]);
  const shell = displaceAroundY(new LatheGeometry(profile, 32), 9, 0.07);
  return { geometry: place(shell, { x: at[0], y: at[1], z: at[2] }), color: look.shell };
};

/** The shield for a mother, or null when that character has none. */
export const buildShield = (themeId: ThemeId, species: SpeciesKey, look: CritterLook): ShieldPart | null => {
  if (themeId === 'spooky-dark') return species === 'PLAYER' ? buildBedsheetCap(look) : buildLeafShield(look);
  return species === 'PLAYER' ? buildSeashell(look, 0.34, 0.26, [0, 0.84, 0.08]) : buildSeashell(look, 0.4, 0.32, [0, 0.28, 0]);
};
