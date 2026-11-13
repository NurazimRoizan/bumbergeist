import { describe, expect, it } from 'vitest';
import { DIRECTIONS } from './address';
import { assertInvariants, createInitialState } from './state';
import { stepSimulation } from './step';
import { makeBelt, MAX_BELT_LENGTH, MIN_BELT_LENGTH, STICKER_TYPES } from './stickers';
import type { BeltEntry, SimulationState, SpeciesId, StartFacing } from './types';

/** Small seeded generator (mulberry32) so every failure is reproducible. */
const seeded = (seed: number): (() => number) => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const pick = <T>(random: () => number, items: readonly T[]): T => {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) throw new Error('pick from empty list');
  return item;
};

const randomBelt = (random: () => number): BeltEntry[] => {
  const length = MIN_BELT_LENGTH + Math.floor(random() * (MAX_BELT_LENGTH - MIN_BELT_LENGTH + 1));
  return Array.from({ length }, () => ({
    type: pick(random, STICKER_TYPES),
    direction: pick(random, DIRECTIONS),
  }));
};

const FACINGS: readonly StartFacing[] = ['LEFT', 'RIGHT', 'UP', 'DOWN'];

const randomMatch = (seed: number): SimulationState => {
  const random = seeded(seed);
  const facing: Record<SpeciesId, StartFacing> = {
    PLAYER: pick(random, FACINGS),
    ENEMY: pick(random, FACINGS),
  };
  const result = createInitialState(makeBelt(randomBelt(random)), makeBelt(randomBelt(random)), undefined, facing);
  if (!result.ok) throw new Error(`seed ${seed}: ${result.error.code}`);
  return result.value;
};

const deepFreeze = <T>(value: T): T => {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
};

const MATCHES = 150;
const STEPS = 300;

describe('fuzz: random legal belts, directions and facings', () => {
  it(`keeps every invariant for ${MATCHES} matches of up to ${STEPS} Steps`, () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= MATCHES; seed++) {
      let state = randomMatch(seed);
      assertInvariants(state);
      for (let i = 0; i < STEPS && state.winner === null; i++) {
        const { nextState, eventEffect } = stepSimulation(state);
        seen.add(eventEffect.type);
        try {
          assertInvariants(nextState);
        } catch (error) {
          throw new Error(`seed ${seed}, step ${i}: ${error instanceof Error ? error.message : String(error)}`);
        }
        state = nextState;
      }
    }
    // The fuzz must actually exercise the interesting rules, not just Peeks.
    for (const type of ['PEEK_PING', 'HAMMER_SMASH', 'EGG_HATCH', 'SLIDE', 'SHELL_UP']) {
      expect(seen.has(type), `effect ${type} never happened`).toBe(true);
    }
  });

  it('is deterministic: the same seed gives the same final state', () => {
    for (const seed of [3, 17, 42, 99]) {
      const play = (): SimulationState => {
        let state = randomMatch(seed);
        for (let i = 0; i < STEPS && state.winner === null; i++) state = stepSimulation(state).nextState;
        return state;
      };
      expect(play()).toEqual(play());
    }
  });

  it('never mutates its input: a deep-frozen state steps without error', () => {
    for (let seed = 1; seed <= 40; seed++) {
      let state = deepFreeze(randomMatch(seed));
      for (let i = 0; i < 60 && state.winner === null; i++) {
        const next = stepSimulation(state).nextState;
        state = deepFreeze(next);
      }
    }
  });
});
