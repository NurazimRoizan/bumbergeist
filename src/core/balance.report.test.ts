import { describe, expect, it } from 'vitest';
import { getPresetBelt, OPPONENT_PRESETS } from './presets';
import { createInitialState } from './state';
import { stepSimulation } from './step';
import { makeBelt } from './stickers';
import { countTiles } from './victory';
import type { BeltEntry, SimulationState, StartFacing, StickerType } from './types';

/**
 * Balance report. Not part of the normal suite: run it on purpose with
 *   $env:BALANCE_REPORT=1; npx vitest --run src/core/balance.report.test.ts
 * It plays every preset against a few Player belts and prints a markdown
 * table. Matches are deterministic, so each pairing is a single game.
 */
const nodeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const enabled = nodeEnv?.BALANCE_REPORT === '1';
const run = enabled ? describe : describe.skip;

const PLAYER_BELTS: ReadonlyArray<{ name: string; types: readonly (StickerType | BeltEntry)[] }> = [
  { name: 'HOP, BONK, EGG (starter)', types: ['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'] },
  { name: 'FAR, BONK', types: ['PEEK_FAR', 'BONK_HAMMER'] },
  { name: 'HOP, CHASE, BONK', types: ['PEEK_HOP', 'BOOT_CHASE', 'BONK_HAMMER'] },
  { name: 'FAR, CHASE, BONK', types: ['PEEK_FAR', 'BOOT_CHASE', 'BONK_HAMMER'] },
  { name: 'HOP, CHASE, BONK, EGG', types: ['PEEK_HOP', 'BOOT_CHASE', 'BONK_HAMMER', 'CLONE_EGG'] },
  {
    name: 'HOP, FAR, SPIN, BONK, EGG, SHELL',
    types: ['PEEK_HOP', 'PEEK_FAR', 'PEEK_SPIN', 'BONK_HAMMER', 'CLONE_EGG', 'SHELL_HIDE'],
  },
  { name: 'SHELL, SLIDE', types: ['SHELL_HIDE', 'BOOT_SLIDE'] },
  { name: 'SPIN, CHASE, BONK, SHELL', types: ['PEEK_SPIN', 'BOOT_CHASE', 'BONK_HAMMER', 'SHELL_HIDE'] },
];
/** Presets always use the default layout (both facing left); facing is a sandbox-only choice. */
const FACINGS: readonly StartFacing[] = ['LEFT'];

/** Presets always start with the Enemy facing left; the Player's facing is varied. */
const newMatch = (
  playerItems: readonly (StickerType | BeltEntry)[],
  enemyBelt: ReturnType<typeof getPresetBelt>,
  playerFacing: StartFacing,
) => {
  const result = createInitialState(makeBelt(playerItems), enemyBelt, undefined, {
    PLAYER: playerFacing,
    ENEMY: 'LEFT',
  });
  if (!result.ok) throw new Error('invalid belt');
  return result.value;
};

interface Outcome {
  winner: string;
  rounds: number;
  turns: number;
  reason: string;
  playerTiles: number;
  enemyTiles: number;
}

const MAX_STEPS = 20000;

const playOut = (start: SimulationState): Outcome => {
  let state = start;
  for (let i = 0; i < MAX_STEPS && state.winner === null; i++) state = stepSimulation(state).nextState;
  const winner = state.winner ?? 'NONE';
  return {
    winner,
    rounds: state.roundNumber,
    turns: state.turnNumber,
    reason: state.roundNumber >= state.maxRounds ? 'time' : 'knockout',
    playerTiles: countTiles(state, 'PLAYER'),
    enemyTiles: countTiles(state, 'ENEMY'),
  };
};

run('balance report', () => {
  it('prints outcomes of every preset against several Player belts', () => {
    const lines: string[] = [
      '| Opponent | Player belt | Player faces | Winner | Rounds | How | Tiles (P/E) |',
      '|---|---|---|---|---|---|---|',
    ];
    for (const preset of OPPONENT_PRESETS) {
      for (const belt of PLAYER_BELTS) {
        for (const facing of FACINGS) {
          const o = playOut(newMatch(belt.types, getPresetBelt(preset), facing));
          lines.push(
            `| L${preset.level} ${preset.name} | ${belt.name} | ${facing} | ${o.winner} | ${o.rounds} | ${o.reason} | ${o.playerTiles}/${o.enemyTiles} |`,
          );
          expect(o.winner).not.toBe('NONE');
        }
      }
    }
    console.log(`\n${lines.join('\n')}\n`);
  });
});
