import { describe, it } from 'vitest';
import { createGame, step } from '../game';
import { summarize } from '../stats';
import type { Species } from '../types';
import { assemblePreset, PRESETS, type PresetId } from './index';

/**
 * The preset balance report (task 2.3), written into docs/darwin-balance.md. Skipped by default because it
 * plays about 1,000 games. Run with:  DARWIN_REPORT=1 npx vitest --run src/core/darwin/presets/presets.report
 */
const run = process.env.DARWIN_REPORT === '1' ? describe : describe.skip;

const get = (id: PresetId, limit: number, arena: number): Species => {
  const result = assemblePreset(id, limit, arena);
  if (!result.ok) throw new Error(`${id}: ${JSON.stringify(result.errors)}`);
  return result.species;
};

const PAIRS: readonly (readonly [PresetId, PresetId])[] = [
  ['hunter', 'replicator'],
  ['replicator', 'virus'],
  ['hunter', 'virus'],
  ['replicator', 'replicator'],
  ['hunter', 'hunter'],
  ['virus', 'virus'],
];

run('preset balance report', () => {
  it('prints the tables', () => {
    const lines: string[] = [];
    lines.push('| Preset | Size | Protects (limit 20) | Start individuals (1,000 cells) |', '|---|---|---|---|');
    for (const preset of PRESETS) {
      const s = get(preset.id, 20, 1000);
      lines.push(`| ${preset.name} | ${s.size} | ${s.protectedOffsets.length} | ${Math.floor(250 / s.size)} |`);
    }
    lines.push('', '| Limit | Species 1 vs species 2 | Wins 1-2-draw | Ended by | Rule breaks | Species 1 grew | Sibling hand-overs per game | Mean instructions |', '|---|---|---|---|---|---|---|---|');
    for (const limit of [20, 10, 5, 0]) {
      for (const [a, b] of PAIRS) {
        const wins = [0, 0, 0];
        const reasons: Record<string, number> = {};
        let breaks = 0;
        let grew = 0;
        let sibling = 0;
        let tSum = 0;
        for (let seed = 1; seed <= 50; seed += 1) {
          const game = createGame({ species: [get(a, limit, 1000), get(b, limit, 1000)], arenaSize: 1000, protectedLimit: limit, timeLimit: 500_000, loopLimit: 2000, seed });
          const startAlive = summarize(game)[0].alive;
          const speciesOf = new Map<number, number>();
          for (const individual of game.individuals.values()) speciesOf.set(individual.id, individual.species);
          game.onEvent = (event) => {
            if (event.kind === 'claim') speciesOf.set(event.child, event.species);
            if (event.kind === 'control' && event.reason === 'protected-probe' && event.from !== null && speciesOf.get(event.from) === speciesOf.get(event.to)) sibling += 1;
          };
          step(game, 500_000);
          tSum += game.t;
          const end = summarize(game);
          const result = game.result;
          if (result !== null) {
            reasons[result.reason] = (reasons[result.reason] ?? 0) + 1;
            wins[result.winner === 1 ? 0 : result.winner === 2 ? 1 : 2] += 1;
          }
          for (const s of end) if (s.exterminated !== null) breaks += 1;
          if (end[0].created > startAlive) grew += 1;
        }
        const ended = Object.entries(reasons).map(([k, v]) => `${k} ${v}`).join(', ');
        lines.push(`| ${limit} | ${a} vs ${b} | ${wins.join('-')} | ${ended} | ${breaks} | ${grew} of 50 | ${Math.round(sibling / 50)} | ${Math.round(tSum / 50)} |`);
      }
    }
    console.log(lines.join('\n'));
  }, 900_000);
});
