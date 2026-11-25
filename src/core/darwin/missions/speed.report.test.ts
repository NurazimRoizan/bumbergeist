import { describe, it } from 'vitest';
import { createGame, step } from '../game';
import { assemblePreset } from '../presets';
import type { GameConfig } from '../types';
import { brainTextFor, MISSIONS, missionConfig } from './index';

/**
 * How long a whole game takes with no drawing (darwin-playable task 8.1), to decide where the Test button runs.
 * Run with: DARWIN_REPORT=1 npx vitest --run src/core/darwin/missions/speed.report
 */
const run = process.env.DARWIN_REPORT === '1' ? describe : describe.skip;

const time = (config: GameConfig): { ms: number; t: number } => {
  const start = performance.now();
  const game = createGame(config);
  step(game, config.timeLimit);
  return { ms: Math.round(performance.now() - start), t: game.t };
};

run('speed report', { timeout: 600_000 }, () => {
  it('prints the time of every mission with its reference brain, and the worst free games', () => {
    const lines: string[] = [];
    for (const mission of MISSIONS) {
      const text = brainTextFor(mission, mission.reference);
      if (!text.ok) throw new Error(mission.id);
      const built = missionConfig(mission, text.text, 'Reference');
      if (!built.ok) throw new Error(mission.id);
      const { ms, t } = time(built.config);
      lines.push(`mission ${mission.id}: ${t} instructions in ${ms} ms`);
    }
    const virus = assemblePreset('virus');
    const hunter = assemblePreset('hunter');
    if (!virus.ok || !hunter.ok) throw new Error('presets');
    for (const timeLimit of [500_000, 2_000_000]) {
      const { ms, t } = time({ species: [virus.species, virus.species], arenaSize: 1000, protectedLimit: 20, timeLimit, loopLimit: 2000, seed: 1 });
      lines.push(`virus vs virus (time-out): ${t} instructions in ${ms} ms`);
    }
    const { ms, t } = time({ species: [hunter.species, hunter.species], arenaSize: 10_000, protectedLimit: 20, timeLimit: 2_000_000, loopLimit: 2000, seed: 1 });
    lines.push(`hunter vs hunter, 10,000 cells: ${t} instructions in ${ms} ms`);
    console.log(lines.join('\n'));
  });
});
