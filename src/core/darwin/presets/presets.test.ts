import { describe, expect, it } from 'vitest';
import { createGame, step } from '../game';
import { summarize } from '../stats';
import type { GameConfig, Species } from '../types';
import { assemblePreset, PRESETS, presetById, protectLine, type PresetId } from './index';

/**
 * The presets against the paper's claims (requirement 9.2). Thresholds come from the measurements in
 * docs/darwin-balance.md (50 seeds, 1,000 cells, limit 20, 500,000 instructions), set a little below them.
 */

const get = (id: PresetId, limit = 20, arena = 1000): Species => {
  const result = assemblePreset(id, limit, arena);
  if (!result.ok) throw new Error(`${id}: ${JSON.stringify(result.errors)}`);
  return result.species;
};

const SEEDS = 50;

const play = (a: Species, b: Species, seed: number, limit = 20, timeLimit = 500_000) => {
  const config: GameConfig = { species: [a, b], arenaSize: 1000, protectedLimit: limit, timeLimit, loopLimit: 2000, seed };
  const game = createGame(config);
  const startAlive = summarize(game).map((s) => s.alive);
  step(game, config.timeLimit);
  return { game, startAlive, end: summarize(game) };
};

describe('presets: text and assembly', () => {
  it('has the three presets with a story each', () => {
    expect(PRESETS.map((preset) => preset.id)).toEqual(['virus', 'replicator', 'hunter']);
    for (const preset of PRESETS) expect(preset.story.length).toBeGreaterThan(40);
    expect(presetById('hunter').name).toBe('Adaptive Hunter');
    expect(() => presetById('nope' as PresetId)).toThrow(RangeError);
  });

  it('assembles at every protected limit and every arena size it fits', () => {
    for (const limit of [20, 10, 5, 0]) {
      for (const arena of [700, 1000, 1500, 2000, 10000]) {
        for (const preset of PRESETS) {
          const result = assemblePreset(preset.id, limit, arena);
          expect(result.ok, `${preset.id} limit ${limit} arena ${arena}`).toBe(true);
          if (result.ok) expect(result.species.protectedOffsets).toHaveLength(Math.min(preset.wantsProtected, limit));
        }
      }
    }
  });

  it('has the sizes written in the balance report, and the Virus is exactly 15 cells like McIlroy\'s', () => {
    expect(get('virus').size).toBe(15);
    expect(get('replicator').size).toBe(39);
    expect(get('hunter').size).toBe(59);
  });

  it('refuses the Hunter in a 400-cell arena with the plain size message (it needs at least 590)', () => {
    const result = assemblePreset('hunter', 20, 400);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0].message).toMatch(/at most 40/);
    expect(assemblePreset('virus', 20, 400).ok).toBe(true);
    expect(assemblePreset('replicator', 20, 400).ok).toBe(true);
  });

  it('writes the protect line for the limit', () => {
    expect(protectLine(15, 20)).toBe('.protect 0-14');
    expect(protectLine(15, 5)).toBe('.protect 0-4');
    expect(protectLine(15, 0)).toMatch(/^; /);
  });
});

describe('presets: the paper\'s claims (50 seeds each)', { timeout: 60_000 }, () => {
  it('never break a rule, in any pairing, at limits 20 and 5 (10 seeds; the report runs 50 at every limit)', () => {
    const problems: string[] = [];
    for (const limit of [20, 5]) {
      for (const a of PRESETS) {
        for (const b of PRESETS) {
          for (let seed = 1; seed <= 10; seed += 1) {
            // 100,000 instructions: every pairing but Virus against Virus has ended by then (see the report).
            const { end } = play(get(a.id, limit), get(b.id, limit), seed, limit, 100_000);
            for (const s of end) if (s.exterminated) problems.push(`${a.id} vs ${b.id} limit ${limit} seed ${seed}: ${s.name} ${s.exterminated.kind}`);
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('the Virus is never killed while the limit lets it protect all 15 cells', () => {
    for (const other of ['replicator', 'hunter'] as const) {
      let suffered = 0;
      for (let seed = 1; seed <= SEEDS; seed += 1) suffered += play(get('virus'), get(other), seed).end[0].killsSuffered;
      expect(suffered, `virus vs ${other}`).toBe(0);
    }
  });

  it('the Virus can be killed once the limit is cut below 15 (why the paper cut it)', () => {
    let suffered = 0;
    for (let seed = 1; seed <= 20; seed += 1) suffered += play(get('virus', 5), get('replicator', 5), seed, 5).end[0].killsSuffered;
    expect(suffered).toBeGreaterThan(0);
  });

  it('the Replicator reproduces: its population grows from the start in most games', () => {
    let grewAgainstItself = 0;
    let grewAgainstVirus = 0;
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const self = play(get('replicator'), get('replicator'), seed);
      if (self.end[0].created > self.startAlive[0]) grewAgainstItself += 1;
      const virus = play(get('replicator'), get('virus'), seed);
      if (virus.end[0].created > virus.startAlive[0]) grewAgainstVirus += 1;
    }
    expect(grewAgainstItself).toBeGreaterThanOrEqual(45); // measured 50 of 50
    expect(grewAgainstVirus).toBeGreaterThanOrEqual(25); // measured 34 of 50
  });

  it('the Adaptive Hunter beats the Replicator in most games', () => {
    let wins = 0;
    for (let seed = 1; seed <= SEEDS; seed += 1) if (play(get('hunter'), get('replicator'), seed).game.result?.winner === 1) wins += 1;
    expect(wins).toBeGreaterThanOrEqual(45); // measured 50 of 50
  });

  it('the Adaptive Hunter adapts: its lines of descent end up poking past the Replicator\'s protected cells', () => {
    const hunter = get('hunter');
    const incOffset = hunter.size - 2;
    const replicatorProtects = get('replicator').protectedOffsets.length;
    const counts = new Map<number, number>();
    for (let seed = 1; seed <= 20; seed += 1) {
      const { game } = play(hunter, get('replicator'), seed);
      for (const individual of game.individuals.values()) {
        if (individual.species !== 1) continue;
        const inc = game.arena.b[individual.origin + incOffset];
        counts.set(inc, (counts.get(inc) ?? 0) + 1);
      }
    }
    const [mostCommon] = [...counts.entries()].sort((x, y) => y[1] - x[1])[0];
    expect(counts.size).toBeGreaterThan(1); // different lines kept different distances
    expect(mostCommon).toBeGreaterThan(replicatorProtects - 1); // the start value 3 does not work; 7 does
    expect(hunter.words[incOffset].b).toBe(3);
  });
});
