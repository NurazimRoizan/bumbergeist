import { ConeGeometry, LatheGeometry, SphereGeometry } from 'three';
import type { BufferGeometry } from 'three';
import type { SpeciesKey, ThemeId } from '../../../ui/theme/themes';
import type { CritterLook } from '../critterLook';
import { CRAB_MOTHER_EYE } from './crab';
import { displaceAroundY, mergeParts, place, profilePoints } from './shared';

/**
 * The little shield each mother wears while `SHIELDED` (requirement 3.3). Each one is a single mesh that sits over the
 * top of her and stays small, so the tile behind her stays visible. The model toggles its `visible`; nothing remounts.
 */
export interface ShieldPart {
  readonly geometry: BufferGeometry;
  readonly color: string;
  /** True when the shield covers the eyes, so the pupils hide while it is worn (the crab). */
  readonly hidesEyes?: boolean;
}

/** A small bedsheet cap for the ghost: a short cone with a wavy rim and a pom-pom. The bow hides while it is worn. */
export const buildBedsheetCap = (look: CritterLook): ShieldPart => {
  const cone = new ConeGeometry(0.27, 0.32, 28, 1);
  displaceAroundY(cone, 7, 0.08, (y) => (y < 0 ? 1 : 0));
  const pom = new SphereGeometry(0.045, 10, 8);
  return {
    geometry: mergeParts([place(cone, { y: 0.95, z: 0.02, rx: -0.1 }), place(pom, { y: 1.13, z: -0.01 })]),
    color: look.playerBody,
  };
};

/** A leaf umbrella for the pumpkin: a small brown leaf perched on top and tipped back. */
export const buildLeafShield = (look: CritterLook): ShieldPart => ({
  geometry: place(new ConeGeometry(0.3, 0.16, 24, 1), { y: 0.9, z: -0.1, rx: -0.45 }),
  color: look.leaf,
});

/** A ribbed seashell dome. */
const shellDome = (radius: number, height: number, at: readonly [number, number, number]): BufferGeometry => {
  const profile = profilePoints([
    [radius, 0],
    [radius * 0.97, height * 0.35],
    [radius * 0.82, height * 0.7],
    [radius * 0.5, height * 0.93],
    [0, height],
  ]);
  const shell = displaceAroundY(new LatheGeometry(profile, 32), 9, 0.07);
  return place(shell, { x: at[0], y: at[1], z: at[2] });
};

/** The duck wears one shell on her head. */
export const buildSeashell = (look: CritterLook, radius: number, height: number, at: readonly [number, number, number]): ShieldPart => ({
  geometry: shellDome(radius, height, at),
  color: look.shell,
});

/**
 * The crab wears two small shells, one over each eye. Each is a full dome that encloses the whole eye (radius 0.1)
 * from just below its underside up past its top, so no white or pupil shows around it.
 */
export const buildEyeShells = (look: CritterLook): ShieldPart => {
  const { x, y, z, r } = CRAB_MOTHER_EYE;
  // The dome starts at the eye's underside (so no tip of white shows below the rim) and ends above its top.
  return {
    geometry: mergeParts([-1, 1].map((side) => shellDome(r + 0.035, 2 * r + 0.03, [side * x, y - r - 0.01, z]))),
    color: look.shell,
    hidesEyes: true,
  };
};
/** The shield for a mother, or null when that character has none. */
export const buildShield = (themeId: ThemeId, species: SpeciesKey, look: CritterLook): ShieldPart | null => {
  if (themeId === 'spooky-dark') return species === 'PLAYER' ? buildBedsheetCap(look) : buildLeafShield(look);
  return species === 'PLAYER' ? buildSeashell(look, 0.34, 0.26, [0, 0.84, 0.08]) : buildEyeShells(look);
};
