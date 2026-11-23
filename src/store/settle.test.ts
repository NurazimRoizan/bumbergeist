import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countTiles, stepSimulation } from '../core';
import type { BeltEntry, SimulationState } from '../core';
import { parsePoolJson } from '../daily/generator/load';
import poolText from '../daily/pool.json?raw';
import { createClock } from './clock';
import { buildLessonState } from './lessonMatch';
import type { LessonMatch } from './lessonMatch';
import { MAX_LOOKAHEAD_STEPS, settledEnd } from './settle';
import { TICK_MS, createGameStore } from './useGameStore';

/** Decision D112: a settled match skips to its end, with exactly the end that playing on gives. */

const pool = parsePoolJson(poolText);

const start = (match: LessonMatch, belt: readonly BeltEntry[]): SimulationState => {
  const built = buildLessonState(match, belt);
  if (!built.ok) throw new Error('bad puzzle');
  return built.value;
};

const playOut = (sim: SimulationState): SimulationState[] => {
  const states = [sim];
  let s = sim;
  for (let i = 0; i < MAX_LOOKAHEAD_STEPS && s.winner === null; i++) {
    s = stepSimulation(s).nextState;
    states.push(s);
  }
  return states;
};

const summary = (s: SimulationState) => ({
  winner: s.winner,
  round: s.roundNumber,
  player: countTiles(s, 'PLAYER'),
  enemy: countTiles(s, 'ENEMY'),
});

describe('settledEnd', () => {
  it('returns the same end as playing on at the first round it says the match is settled (a third of the pool, both belts)', () => {
    let skips = 0;
    let worstMs = 0;
    for (const puzzle of pool.filter((_, i) => i % 3 === 0)) {
      for (const belt of [puzzle.solution, puzzle.startBelt]) {
        const states = playOut(start(puzzle.match, belt));
        const end = states[states.length - 1]!;
        for (let i = 1; i < states.length - 1; i++) {
          const s = states[i]!;
          if (s.roundNumber === states[i - 1]!.roundNumber) continue; // the store only looks at a new round
          const t0 = performance.now();
          const settled = settledEnd(s);
          worstMs = Math.max(worstMs, performance.now() - t0);
          if (settled === null) continue;
          skips++;
          expect(summary(settled.state), puzzle.id).toEqual(summary(end));
          expect(settled.steps, puzzle.id).toBe(states.length - 1 - i);
          // Settled means no tile count changes from here to the end.
          for (const later of states.slice(i)) expect([countTiles(later, 'PLAYER'), countTiles(later, 'ENEMY')]).toEqual([summary(s).player, summary(s).enemy]);
          break; // the first settle point is the one the store acts on
        }
      }
    }
    expect(skips).toBeGreaterThan(0);
    console.log(`settle look-ahead: ${skips} skips, slowest single look-ahead ${worstMs.toFixed(1)} ms`);
  }, 60_000);

  it('is null for a finished match and leaves its input alone', () => {
    const puzzle = pool[0]!;
    const sim = start(puzzle.match, puzzle.solution);
    const before = JSON.stringify(sim);
    settledEnd(sim);
    expect(JSON.stringify(sim)).toBe(before);
    const states = playOut(sim);
    expect(settledEnd(states[states.length - 1]!)).toBeNull();
  });
});

describe('the game store skips a settled match (D112)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  /** A puzzle whose solution settles before its round limit. */
  const settling = pool.find((p) => {
    const states = playOut(start(p.match, p.solution));
    return states.some((s, i) => i > 0 && s.roundNumber !== states[i - 1]!.roundNumber && s.roundNumber < p.match.maxRounds - 1 && settledEnd(s) !== null);
  })!;

  it('finds a puzzle to test with', () => {
    expect(settling).toBeDefined();
  });

  it('while playing: jumps to the same end, says from which round, and publishes the final step', () => {
    const store = createGameStore(createClock());
    store.getState().selectDailyPuzzle(settling.match, settling.solution, settling.id, settling.rules);
    const expected = summary(playOut(store.getState().sim).at(-1)!);
    store.getState().play();
    for (let i = 0; i < 100_000 && store.getState().playback !== 'finished'; i++) vi.advanceTimersByTime(TICK_MS[1]);
    const g = store.getState();
    expect(g.playback).toBe('finished');
    expect(summary(g.sim)).toEqual(expected);
    expect(g.skippedFrom).not.toBeNull();
    expect(g.skippedFrom!).toBeLessThan(settling.match.maxRounds);
    expect(g.published?.state).toBe(g.sim);
    g.reset();
    expect(store.getState().skippedFrom).toBeNull();
  });

  it('never skips on Step', () => {
    const store = createGameStore(createClock());
    store.getState().selectDailyPuzzle(settling.match, settling.solution, settling.id, settling.rules);
    for (let i = 0; i < 100_000 && store.getState().playback !== 'finished'; i++) store.getState().step();
    expect(store.getState().skippedFrom).toBeNull();
    expect(store.getState().sim.roundNumber).toBe(settling.match.maxRounds);
  });

  it('never skips in a tutorial lesson', () => {
    const store = createGameStore(createClock());
    store.getState().selectLesson(settling.match, settling.solution, 'test');
    store.getState().play();
    for (let i = 0; i < 100_000 && store.getState().playback !== 'finished'; i++) vi.advanceTimersByTime(TICK_MS[1]);
    expect(store.getState().skippedFrom).toBeNull();
  });
});
