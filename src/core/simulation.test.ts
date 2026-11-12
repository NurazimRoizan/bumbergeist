import { describe, expect, it } from 'vitest';
import { getPresetBelt, OPPONENT_PRESETS } from './presets';
import { assertInvariants, createInitialState } from './state';
import { stepSimulation } from './step';
import { makeBelt } from './stickers';
import type { SimulationState, Sticker, StickerType } from './types';

const MAX_STEPS = 5000; // far above 60 rounds x many critters x 6-step combos for these matchups

const PLAYER_BELTS: Record<string, StickerType[]> = {
  starter: ['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'],
  scout: ['PEEK_FAR', 'BONK_HAMMER'],
  turtle: ['SHELL_HIDE', 'CLONE_EGG', 'PEEK_HOP', 'BONK_HAMMER'],
  dodger: ['BOOT_SLIDE', 'PEEK_SPIN', 'BONK_HAMMER', 'CLONE_EGG', 'PEEK_FAR'],
  swarm: ['CLONE_EGG', 'CLONE_EGG'],
  peekOnly: ['PEEK_HOP', 'PEEK_FAR', 'PEEK_SPIN', 'PEEK_HOP', 'PEEK_FAR', 'PEEK_SPIN'],
  allStickers: ['PEEK_HOP', 'PEEK_FAR', 'PEEK_SPIN', 'BONK_HAMMER', 'CLONE_EGG', 'SHELL_HIDE'],
};

const run = (player: Sticker[], enemy: Sticker[]): { final: SimulationState; steps: number } => {
  const init = createInitialState(player, enemy);
  if (!init.ok) throw new Error('bad belts');
  let s = init.value;
  let steps = 0;
  while (s.winner === null && steps < MAX_STEPS) {
    s = stepSimulation(s).nextState;
    assertInvariants(s);
    steps += 1;
  }
  return { final: s, steps };
};

describe('full-match simulation (invariants after every step)', () => {
  for (const preset of OPPONENT_PRESETS) {
    for (const [name, types] of Object.entries(PLAYER_BELTS)) {
      it(`L${preset.level} ${preset.name} vs ${name} finishes with a winner`, () => {
        const { final, steps } = run(makeBelt(types), getPresetBelt(preset));
        expect(final.winner).not.toBeNull();
        expect(steps).toBeLessThan(MAX_STEPS);
        expect(final.roundNumber).toBeLessThanOrEqual(final.maxRounds);
      });
    }
  }

  it('presets can fight each other too', () => {
    for (const a of OPPONENT_PRESETS) {
      for (const b of OPPONENT_PRESETS) {
        const { final } = run(getPresetBelt(a), getPresetBelt(b));
        expect(final.winner).not.toBeNull();
      }
    }
  });

  it('a time-limit finish awards the species with more tiles', () => {
    // Two cloners that never attack must reach the round limit.
    const { final } = run(makeBelt(['CLONE_EGG', 'CLONE_EGG']), makeBelt(['SHELL_HIDE', 'CLONE_EGG']));
    expect(final.roundNumber).toBe(final.maxRounds);
    const tiles = (sp: 'PLAYER' | 'ENEMY') =>
      Object.values(final.critters)
        .filter((c) => c.species === sp && c.status !== 'DEAD')
        .reduce((n, c) => n + c.bodyCells.length, 0);
    const p = tiles('PLAYER');
    const e = tiles('ENEMY');
    expect(final.winner).toBe(p === e ? 'DRAW' : p > e ? 'PLAYER' : 'ENEMY');
  });

  it('is fully deterministic: the same matchup yields the identical final state', () => {
    const a = run(makeBelt(PLAYER_BELTS.starter ?? []), getPresetBelt(OPPONENT_PRESETS[3]!));
    const b = run(makeBelt(PLAYER_BELTS.starter ?? []), getPresetBelt(OPPONENT_PRESETS[3]!));
    expect(a.final).toEqual(b.final);
    expect(a.steps).toBe(b.steps);
  });
});
