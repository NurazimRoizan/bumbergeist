import { describe, expect, it } from 'vitest';
import { critterLook } from '../critterLook';
import { LITTLE_FOOTPRINT, LITTLE_HEIGHT, MIN_HEIGHT_RATIO, MIN_WIDTH_RATIO, MOTHER_FOOTPRINT, MOTHER_HEIGHT } from '../critterSpec';
import type { CritterRole } from '../critterSpec';
import type { CritterParts } from '../modelTypes';
import { buildCrab, CRAB_MOTHER_EYE } from './crab';
import { buildDuck } from './duck';
import { buildGhost } from './ghost';
import { buildEyeShells } from './shields';
import { buildPumpkin } from './pumpkin';
import { buildRocks, buildRipple, buildVine, buildWisp } from './joints';
import { measure, mergeParts, triangleCount } from './shared';

const TRIANGLE_BUDGET = { mother: 4000, little: 1500 } as const;

const factories = [
  ['ghost', buildGhost, 'spooky-dark'],
  ['pumpkin', buildPumpkin, 'spooky-dark'],
  ['duck', buildDuck, 'bath-light'],
  ['crab', buildCrab, 'bath-light'],
] as const;

/** All geometry of a built character as one box (body, accents and glow). */
const wholeBox = (parts: CritterParts) => {
  const all = [parts.body, parts.details, ...(parts.glow ? [parts.glow] : [])].map((g) => {
    const flat = g.index ? g.toNonIndexed() : g.clone();
    flat.deleteAttribute('uv');
    flat.deleteAttribute('color');
    return flat;
  });
  return measure(mergeParts(all));
};

const triangles = (parts: CritterParts, role: CritterRole): number =>
  [parts.body, parts.details, ...(parts.glow ? [parts.glow] : [])].reduce((sum, g) => sum + triangleCount(g), 0) + (role === 'mother' ? 0 : 0);

describe.each(factories)('%s', (name, build, themeId) => {
  const look = critterLook(themeId);
  const mother = build('mother', look);
  const little = build('little', look);

  it('fits its footprint and never leaves its tile', () => {
    const m = wholeBox(mother);
    const l = wholeBox(little);
    expect(Math.max(m.width, m.depth), `${name} mother`).toBeLessThanOrEqual(MOTHER_FOOTPRINT + 0.005);
    expect(Math.max(l.width, l.depth), `${name} little`).toBeLessThanOrEqual(LITTLE_FOOTPRINT + 0.005);
  });

  it('has the heights from the size language, accessories included', () => {
    const m = wholeBox(mother);
    const l = wholeBox(little);
    expect(m.maxY).toBeGreaterThanOrEqual(MOTHER_HEIGHT.min);
    expect(m.maxY).toBeLessThanOrEqual(MOTHER_HEIGHT.max);
    expect(l.maxY).toBeGreaterThanOrEqual(LITTLE_HEIGHT.min);
    expect(l.maxY).toBeLessThanOrEqual(LITTLE_HEIGHT.max);
  });

  it('makes the mother at least 1.4x wider and 2x taller than a little one (measured from the built geometry)', () => {
    const m = wholeBox(mother);
    const l = wholeBox(little);
    expect(Math.max(m.width, m.depth) / Math.max(l.width, l.depth)).toBeGreaterThanOrEqual(MIN_WIDTH_RATIO);
    expect(m.maxY / l.maxY).toBeGreaterThanOrEqual(MIN_HEIGHT_RATIO);
  });

  it('stays inside the triangle budgets', () => {
    expect(triangles(mother, 'mother')).toBeLessThanOrEqual(TRIANGLE_BUDGET.mother);
    expect(triangles(little, 'little')).toBeLessThanOrEqual(TRIANGLE_BUDGET.little);
  });

  it('gives the mother a feature the little one lacks', () => {
    expect(triangleCount(mother.details)).toBeGreaterThan(triangleCount(little.details));
  });

  it('has bigger eyes relative to the body on the little one (cuter proportions)', () => {
    const eyeToBody = (parts: CritterParts) => (parts.face.size.h * 2) / wholeBox(parts).maxY;
    expect(eyeToBody(little)).toBeGreaterThan(eyeToBody(mother));
  });

  it('puts the eyes on the front of the body, above the middle', () => {
    for (const parts of [mother, little]) {
      expect(parts.face.eye.z).toBeGreaterThan(0.05);
      expect(parts.face.eye.y).toBeGreaterThan(0);
    }
  });
});

describe('mama crab eye shells', () => {
  it('enclose each whole eye, from its underside to past its top and out to its sides', () => {
    const shield = buildEyeShells(critterLook('bath-light'));
    const m = measure(shield.geometry);
    const { x, y, r } = CRAB_MOTHER_EYE;
    expect(m.minY).toBeLessThanOrEqual(y - r);
    expect(m.maxY).toBeGreaterThanOrEqual(y + r);
    expect(m.width / 2).toBeGreaterThanOrEqual(x + r);
    expect(shield.hidesEyes).toBe(true);
  });

  it('matches where the crab is built', () => {
    const mother = buildCrab('mother', critterLook('bath-light'));
    expect(mother.face.eye.y).toBeCloseTo(CRAB_MOTHER_EYE.y, 5);
    expect(mother.face.eye.x).toBeCloseTo(CRAB_MOTHER_EYE.x, 5);
  });
});

describe('joints', () => {
  it('stay low and thin, under both silhouettes', () => {
    for (const geometry of [buildWisp('#ffffff'), buildVine('#00ff00'), buildRipple('#00ffff'), buildRocks('#ffffff', '#999999')]) {
      const m = measure(geometry);
      expect(m.maxY).toBeLessThan(LITTLE_HEIGHT.min);
      expect(m.depth).toBeLessThan(LITTLE_FOOTPRINT);
      expect(m.width).toBeLessThanOrEqual(1.05);
    }
  });
});