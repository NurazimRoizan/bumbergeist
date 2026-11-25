import { describe, it } from 'vitest';
import { compile } from '../blocks/compile';
import { presetBrain } from '../blocks/presetBrains';
import { starterBrain, createIdMaker } from '../blocks/types';
import type { Brain } from '../blocks/types';
import { createGame, step } from '../game';
import { sizeCap } from '../types';
import { MISSIONS, missionConfig, missionStars, outcomeOf } from './index';

/**
 * Prints how sample creatures do in every mission (the tuning table for docs/darwin-missions.md).
 * Run with: DARWIN_REPORT=1 npx vitest --run src/core/darwin/missions/missions.report
 */
const run = process.env.DARWIN_REPORT === '1' ? describe : describe.skip;

const samples: [string, Brain][] = [
  ['empty', { name: 'Empty', hide: 0, steps: [] }],
  ['starter', starterBrain(createIdMaker())],
  ['virus', presetBrain('virus')],
  ['replicator', presetBrain('replicator')],
  ['hunter', presetBrain('hunter')],
];

run('mission report', { timeout: 300_000 }, () => {
  it('prints the table', () => {
    const lines = ['| Mission | ' + samples.map(([name]) => name).join(' | ') + ' |', '|---|' + samples.map(() => '---|').join('')];
    for (const mission of MISSIONS) {
      const cells: string[] = [];
      for (const [, brain] of [...samples, ['reference', mission.reference] as [string, Brain]]) {
        const compiled = compile(brain, { protectedLimit: mission.rules.protectedLimit, sizeCap: sizeCap(mission.rules.arenaSize) });
        if (!compiled.ok) {
          cells.push('cannot play');
          continue;
        }
        const built = missionConfig(mission, compiled.text, brain.name);
        if (!built.ok) {
          cells.push('cannot play');
          continue;
        }
        const game = createGame(built.config);
        step(game, built.config.timeLimit);
        const o = outcomeOf(game);
        cells.push(`${missionStars(mission, o, built.bodySize)}* w${o.winner} t${o.t} c${o.player.cells} copies${o.player.copies} lost${o.player.killsSuffered} size${built.bodySize}`);
      }
      lines.push(`| ${mission.id} | ${cells.join(' | ')} |`);
    }
    console.log(lines.join('\n'));
  });
});
