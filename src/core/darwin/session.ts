import { createGame, step, type StepOptions, type StepResult } from './game';
import { restoreSnapshot, takeSnapshot, type Snapshot } from './snapshot';
import type { Placement } from './setup';
import type { Game } from './state';
import { createPopulationLog, samplePopulation, type PopulationLog } from './stats';
import type { GameConfig, GameEvent } from './types';

/**
 * A game together with what the player needs to watch it and go back (requirement 10, design 5): snapshots every
 * so often, the population log, the master list of events, and `seek`, which jumps to any instruction count by
 * restoring the nearest earlier snapshot and running forward. The engine is deterministic, so the result is
 * the same as running straight through.
 */
export interface Session {
  readonly game: Game;
  readonly snapshots: Snapshot[];
  readonly population: PopulationLog;
  /** Instructions between snapshots. */
  readonly snapshotEvery: number;
  /** The highest instruction count reached so far. Events and samples are only recorded the first time. */
  frontier: number;
  /** Runs forward. Like `step`, but also keeps snapshots and the population log. */
  advance(count: number, options?: StepOptions): StepResult;
  /** Moves to instruction count `t` (forward or back). Stops early if the game ends first. */
  seek(t: number): void;
}

/** One snapshot every 10,000 instructions, or fewer for very long games, so there are about 300 at most. */
export const snapshotInterval = (timeLimit: number): number => Math.max(10_000, Math.ceil(timeLimit / 300));

export const createSession = (config: GameConfig, placements?: readonly Placement[]): Session => {
  const game = placements === undefined ? createGame(config) : createGame(config, placements);
  const snapshotEvery = snapshotInterval(config.timeLimit);
  const population = createPopulationLog(game);
  const masterEvents = game.events;
  const snapshots: Snapshot[] = [takeSnapshot(game)];

  const session: Session = {
    game,
    snapshots,
    population,
    snapshotEvery,
    frontier: 0,
    advance(count, options = {}) {
      const startT = game.t;
      let stoppedOn: GameEvent | null = null;
      while (game.t - startT < count && game.result === null) {
        const replaying = game.t < session.frontier;
        game.events = replaying ? [] : masterEvents;
        const untilSample = population.stride - (game.t % population.stride);
        const untilSnapshot = snapshotEvery - (game.t % snapshotEvery);
        let chunk = Math.min(count - (game.t - startT), untilSample, untilSnapshot);
        if (replaying) chunk = Math.min(chunk, session.frontier - game.t);
        const result = step(game, chunk, options);
        if (game.t > session.frontier) {
          session.frontier = game.t;
          if (game.t % population.stride === 0 || game.result !== null) samplePopulation(population, game);
          if (game.t % snapshotEvery === 0) snapshots.push(takeSnapshot(game));
        }
        if (result.stoppedOn !== null) {
          stoppedOn = result.stoppedOn;
          break;
        }
        if (result.executed === 0) break;
      }
      game.events = masterEvents;
      return { executed: game.t - startT, stoppedOn };
    },
    seek(t) {
      const target = Math.max(0, Math.floor(t));
      let best: Snapshot | null = null;
      for (const snapshot of snapshots) {
        if (snapshot.t <= target && (best === null || snapshot.t > best.t)) best = snapshot;
      }
      if (best !== null && (target < game.t || best.t > game.t)) restoreSnapshot(game, best);
      if (target > game.t) session.advance(target - game.t);
      game.events = masterEvents;
    },
  };
  return session;
};
