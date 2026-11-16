import { describe, expect, it } from 'vitest';
import { THEME_IDS } from '../../ui/theme/themes';
import type { SpeciesKey } from '../../ui/theme/themes';
import { IDLE_MAX_FLASHES_PER_SECOND, IDLE_MAX_POSITION, IDLE_MAX_ROTATION, flashesPerSecond, idlePlanFor } from './idlePlan';
import type { CritterRole } from './critterSpec';

const SPECIES: readonly SpeciesKey[] = ['PLAYER', 'ENEMY'];
const ROLES: readonly CritterRole[] = ['mother', 'little'];

describe('idle plans', () => {
  it('keeps every amplitude small enough that a creature never leaves its tile', () => {
    for (const theme of THEME_IDS) for (const species of SPECIES) for (const role of ROLES) {
      const plan = idlePlanFor(theme, species, role, 5);
      expect(plan.bob).toBeLessThanOrEqual(IDLE_MAX_POSITION);
      expect(plan.shuffle).toBeLessThanOrEqual(IDLE_MAX_POSITION);
      expect(plan.sway).toBeLessThanOrEqual(IDLE_MAX_ROTATION + 1e-9);
      expect(plan.squash).toBeLessThanOrEqual(0.06);
    }
  });

  it('gives every character some motion', () => {
    for (const theme of THEME_IDS) for (const species of SPECIES) {
      const plan = idlePlanFor(theme, species, 'mother', 0);
      expect(plan.bob + plan.shuffle + plan.sway + plan.squash).toBeGreaterThan(0);
    }
  });

  it('starts all 64 cells at different points, and neighbours well apart', () => {
    const phases = Array.from({ length: 64 }, (_, i) => idlePlanFor('spooky-dark', 'PLAYER', 'little', i).phaseMs);
    expect(new Set(phases).size).toBe(64);
    const period = idlePlanFor('spooky-dark', 'PLAYER', 'little', 0).periodMs * 2;
    for (let i = 0; i < 63; i += 1) {
      const gap = Math.abs(phases[i] - phases[i + 1]);
      expect(Math.min(gap, period - gap)).toBeGreaterThan(period * 0.05);
    }
  });

  it('never flashes faster than 3 times a second', () => {
    for (const theme of THEME_IDS) for (const species of SPECIES) for (const role of ROLES) {
      expect(flashesPerSecond(idlePlanFor(theme, species, role, 0))).toBeLessThanOrEqual(IDLE_MAX_FLASHES_PER_SECOND);
    }
  });

  it('only the pumpkin has a glow flicker', () => {
    expect(idlePlanFor('spooky-dark', 'ENEMY', 'mother', 0).glow).not.toBeNull();
    expect(idlePlanFor('spooky-dark', 'PLAYER', 'mother', 0).glow).toBeNull();
    expect(idlePlanFor('bath-light', 'ENEMY', 'mother', 0).glow).toBeNull();
  });
});
