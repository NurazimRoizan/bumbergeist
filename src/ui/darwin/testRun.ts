import { createGame, step } from '../../core/darwin';
import type { Game, GameConfig } from '../../core/darwin';

/**
 * Runs a whole game off screen for the Test button (spec `darwin-playable`, requirement 5.5). Measured in task 8.1:
 * every mission finishes in under 90 ms and the slowest free game (two Viruses to 2,000,000 instructions) in about
 * a second, so it runs on the main thread in slices with a pause between them, and the page never freezes.
 */

export interface TestRunner {
  readonly schedule: (next: () => void) => void;
  readonly sliceSize?: number;
}

export interface TestHandle {
  cancel(): void;
}

const browserSchedule = (next: () => void): void => {
  setTimeout(next, 0);
};

export const runTest = (
  config: GameConfig,
  onProgress: (t: number, limit: number) => void,
  onDone: (game: Game) => void,
  { schedule = browserSchedule, sliceSize = 100_000 }: Partial<TestRunner> = {},
): TestHandle => {
  const game = createGame(config);
  let cancelled = false;
  const slice = (): void => {
    if (cancelled) return;
    step(game, Math.min(sliceSize, config.timeLimit - game.t));
    if (game.result !== null || game.t >= config.timeLimit) {
      onDone(game);
      return;
    }
    onProgress(game.t, config.timeLimit);
    schedule(slice);
  };
  schedule(slice);
  return {
    cancel() {
      cancelled = true;
    },
  };
};
