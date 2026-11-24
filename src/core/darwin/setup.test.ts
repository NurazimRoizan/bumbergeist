import { describe, expect, it } from 'vitest';
import { createGame } from './game';
import { firstToRun, placeIndividuals, startCount, startShare, validateConfig } from './setup';
import { assembleOrThrow, filler } from './test-utils';
import type { GameConfig } from './types';

const config = (programs: string[], overrides: Partial<GameConfig> = {}): GameConfig => ({
  species: programs.map((text) => assembleOrThrow(text)),
  arenaSize: 1000,
  protectedLimit: 20,
  timeLimit: 100_000,
  loopLimit: 2000,
  seed: 1,
  ...overrides,
});

describe('start share and counts', () => {
  it('is the lesser of 2000 and A / (2M), divided by the species size', () => {
    expect(startShare(1000, 2)).toBe(250);
    expect(startShare(1000, 4)).toBe(125);
    expect(startShare(10000, 2)).toBe(2000);
    expect(startShare(100000, 2)).toBe(2000);
    expect(startCount(1000, 2, 30)).toBe(8);
    expect(startCount(1000, 2, 100)).toBe(2);
    expect(startCount(10000, 2, 44)).toBe(45);
    expect(startCount(1000, 4, 126)).toBe(0);
  });
});

describe('placement', () => {
  const programs = [filler(30), filler(44)];

  it('places the right number of individuals of each species', () => {
    const placements = placeIndividuals(config(programs));
    expect(placements.filter((p) => p.species === 1)).toHaveLength(8);
    expect(placements.filter((p) => p.species === 2)).toHaveLength(5);
  });

  it('never overlaps or leaves the arena, for many seeds, arena sizes and species counts', () => {
    const problems: string[] = [];
    for (let seed = 1; seed <= 200; seed += 1) {
      for (const arenaSize of [400, 1000, 2000]) {
        for (const count of [2, 3, 4]) {
          const cfg = config(Array.from({ length: count }, (_, i) => filler(15 + i * 7)), { seed, arenaSize });
          const placements = placeIndividuals(cfg);
          const used = new Uint8Array(arenaSize);
          for (const placement of placements) {
            const size = cfg.species[placement.species - 1].size;
            if (placement.origin < 0 || placement.origin + size > arenaSize) problems.push(`outside: seed ${seed} A ${arenaSize}`);
            for (let cell = placement.origin; cell < placement.origin + size; cell += 1) {
              if (used[cell] === 1) problems.push(`overlap: seed ${seed} A ${arenaSize} cell ${cell}`);
              used[cell] = 1;
            }
          }
          for (let index = 0; index < count; index += 1) {
            const placed = placements.filter((p) => p.species === index + 1).length;
            if (placed !== startCount(arenaSize, count, cfg.species[index].size)) problems.push(`count: seed ${seed} A ${arenaSize} species ${index + 1}`);
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });
  it('gives the same layout for the same seed and a different one for another seed', () => {
    const a = placeIndividuals(config(programs, { seed: 5 }));
    const b = placeIndividuals(config(programs, { seed: 5 }));
    const c = placeIndividuals(config(programs, { seed: 6 }));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('starts with control at the smallest species, at the lowest address on a tie', () => {
    const cfg = config([filler(44), filler(30)]);
    const placements = placeIndividuals(cfg);
    const first = firstToRun(cfg, placements);
    expect(first?.species).toBe(2);
    const lowest = Math.min(...placements.filter((p) => p.species === 2).map((p) => p.origin));
    expect(first?.origin).toBe(lowest);

    const tie = config([filler(30), filler(30)]);
    const tiePlacements = placeIndividuals(tie);
    expect(firstToRun(tie, tiePlacements)?.origin).toBe(Math.min(...tiePlacements.map((p) => p.origin)));
  });

  it('is what createGame uses: the game starts with the placed individuals and the first one in control', () => {
    const cfg = config(programs);
    const game = createGame(cfg);
    expect(game.individuals.size).toBe(13);
    expect(game.species[0].stats).toMatchObject({ alive: 8, cells: 240, created: 8 });
    expect(game.current?.species).toBe(1);
    for (const individual of game.individuals.values()) {
      const size = cfg.species[individual.species - 1].size;
      expect(game.arena.owner[individual.origin]).toBe(individual.id + 1);
      expect(game.arena.owner[individual.origin + size - 1]).toBe(individual.id + 1);
    }
  });
});

describe('validateConfig', () => {
  it('accepts a normal config', () => {
    expect(validateConfig(config([filler(30), filler(44)]))).toEqual([]);
  });

  it('wants two to four species', () => {
    expect(validateConfig(config([filler(30)]))[0]).toMatch(/at least two/);
    expect(validateConfig(config([filler(5), filler(5), filler(5), filler(5), filler(5)]))[0]).toMatch(/at most four/);
  });

  it('refuses a species bigger than the cap, in plain words', () => {
    expect(validateConfig(config([filler(101), filler(30)]))[0]).toMatch(/allows at most 100/);
    // The cap (A / 10) is always below the start share (A / 8 or more for up to four species), so a species that
    // passes the cap always gets at least one individual.
    expect(validateConfig(config([filler(100), filler(30)], { arenaSize: 1000 }))).toEqual([]);
    expect(validateConfig(config([filler(100), filler(30), filler(30), filler(30)], { arenaSize: 1000 }))).toEqual([]);
  });

  it('checks the limits and the numbers', () => {
    expect(validateConfig(config([filler(30), filler(30)], { arenaSize: 10 }))[0]).toMatch(/at least 40 cells/);
    expect(validateConfig(config([filler(30), filler(30)], { timeLimit: 0 }))[0]).toMatch(/time limit/);
    expect(validateConfig(config([filler(30), filler(30)], { loopLimit: 0 }))[0]).toMatch(/loop limit/);
    expect(validateConfig(config([filler(30), filler(30)], { seed: 1.5 }))[0]).toMatch(/seed/);
    const protectedMany = config([`.protect 0-9\n${filler(30)}`, filler(30)], { protectedLimit: 5 });
    expect(validateConfig(protectedMany)[0]).toMatch(/protects 10 cells, but the limit is 5/);
  });

  it('makes createGame throw a RangeError with the reasons', () => {
    expect(() => createGame(config([filler(30)]))).toThrow(RangeError);
    expect(() => createGame(config([filler(101), filler(30)]))).toThrow(/at most 100/);
  });
});
