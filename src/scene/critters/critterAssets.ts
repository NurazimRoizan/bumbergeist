import { ExtrudeGeometry, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Shape, SphereGeometry, TorusGeometry } from 'three';
import type { BufferGeometry, Material } from 'three';
import type { SpeciesKey, ThemeId } from '../../ui/theme/themes';
import type { AssetBuilder, CritterAssets } from './assetCache';
import { critterLook } from './critterLook';
import type { CritterLook } from './critterLook';
import type { CritterRole } from './critterSpec';
import { buildCrab } from './geometry/crab';
import { buildDuck } from './geometry/duck';
import { buildGhost } from './geometry/ghost';
import { buildPumpkin } from './geometry/pumpkin';
import { buildShield } from './geometry/shields';
import { measure, place } from './geometry/shared';
import type { CritterParts, FaceSpec, ModelAssets } from './modelTypes';

/** Which characters have a built model yet; the others keep the placeholder boxes until their task lands. */
const FACTORIES: Readonly<Record<string, ((role: CritterRole, look: CritterLook) => CritterParts) | undefined>> = {
  'spooky-dark:PLAYER': buildGhost,
  'spooky-dark:ENEMY': buildPumpkin,
  'bath-light:PLAYER': buildDuck,
  'bath-light:ENEMY': buildCrab,
};

/** Open and closed (sleeping) eye geometries for a face spec. */
const buildEyes = (spec: FaceSpec): { open: BufferGeometry; closed: BufferGeometry } => {
  if (spec.shape === 'oval') {
    return {
      open: new SphereGeometry(1, 16, 12).scale(spec.size.w, spec.size.h, spec.size.d),
      closed: place(new TorusGeometry(spec.closedRadius, spec.closedRadius * 0.3, 6, 14, Math.PI), { rz: Math.PI }),
    };
  }
  const triangle = new Shape();
  triangle.moveTo(0, spec.size.h);
  triangle.lineTo(-spec.size.w, -spec.size.h);
  triangle.lineTo(spec.size.w, -spec.size.h);
  triangle.closePath();
  return {
    open: new ExtrudeGeometry(triangle, { depth: spec.size.d, bevelEnabled: false }),
    closed: place(new TorusGeometry(spec.closedRadius, spec.closedRadius * 0.3, 6, 14, Math.PI), { rz: Math.PI }),
  };
};

/** Builds the shared assets of one character role, or empty assets (no model) when it has no factory yet. */
export const buildCritterAssets: AssetBuilder = (themeId: ThemeId, species: SpeciesKey, role: CritterRole): CritterAssets => {
  const factory = FACTORIES[`${themeId}:${species}`];
  if (!factory) return { geometries: [], materials: [], model: null };
  const look = critterLook(themeId);
  const parts = factory(role, look);
  const eyes = buildEyes(parts.face);

  const bodyParams = {
    color: parts.bodyColor,
    emissive: parts.bodyColor,
    emissiveIntensity: parts.bodyEmissive,
    roughness: parts.bodyRoughness,
  };
  const bodyMaterial: Material = parts.clearcoat ? new MeshPhysicalMaterial({ ...bodyParams, clearcoat: parts.clearcoat, clearcoatRoughness: 0.25 }) : new MeshStandardMaterial(bodyParams);
  const detailsMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const glowMaterial = parts.glow ? new MeshBasicMaterial({ color: look.glow }) : null;
  const faceMaterial: Material = parts.face.glowing ? new MeshBasicMaterial({ color: look.glow }) : new MeshStandardMaterial({ color: look.eye, roughness: 0.4 });

  const shieldPart = role === 'mother' ? buildShield(themeId, species, look) : null;
  const shieldMaterial = shieldPart ? new MeshStandardMaterial({ color: shieldPart.color, roughness: 0.55 }) : null;
  const jointOpacity = parts.jointOpacity ?? 1;
  const jointMaterial = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.6,
    transparent: jointOpacity < 1,
    opacity: jointOpacity,
    depthWrite: jointOpacity >= 1,
  });
  const geometries = [parts.body, parts.details, ...(parts.accessory ? [parts.accessory] : []), parts.joint, eyes.open, eyes.closed, ...(parts.glow ? [parts.glow] : []), ...(shieldPart ? [shieldPart.geometry] : [])];
  const materials: Material[] = [bodyMaterial, detailsMaterial, jointMaterial, faceMaterial, ...(glowMaterial ? [glowMaterial] : []), ...(shieldMaterial ? [shieldMaterial] : [])];
  const model: ModelAssets = {
    body: { geometry: parts.body, material: bodyMaterial },
    details: { geometry: parts.details, material: detailsMaterial },
    glow: parts.glow && glowMaterial ? { geometry: parts.glow, material: glowMaterial } : null,
    accessory: parts.accessory ?? null,
    shield: shieldPart && shieldMaterial ? { geometry: shieldPart.geometry, material: shieldMaterial, hidesEyes: shieldPart.hidesEyes === true } : null,
    joint: { geometry: parts.joint, material: jointMaterial },
    face: { spec: parts.face, open: eyes.open, closed: eyes.closed, material: faceMaterial },
    top: Math.max(measure(parts.body).maxY, measure(parts.details).maxY),
  };
  return { geometries, materials, model };
};