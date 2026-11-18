import { describe, expect, it } from 'vitest';
import { createSettingsStore } from '../../store/settingsStore';
import type { PresetLevelId } from '../../store/settingsStore';
import type { OpponentId } from '../../store/useGameStore';
import { restoreLastLevel, trackLastLevel } from './lastLevel';
import type { GameLevelLike } from './lastLevel';

/** A tiny game store: only the opponent, with the same getState and subscribe shape. */
function fakeGame(initial: OpponentId = 'L1') {
  let opponentId = initial;
  const listeners = new Set<(s: { opponentId: OpponentId }, p: { opponentId: OpponentId }) => void>();
  const selected: OpponentId[] = [];
  const game: GameLevelLike = {
    getState: () => ({
      opponentId,
      selectOpponent(id) {
        selected.push(id);
        const previous = { opponentId };
        opponentId = id;
        for (const l of listeners) l({ opponentId }, previous);
      },
    }),
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
  return { game, selected };
}

describe('restoreLastLevel', () => {
  it('opens the saved level', () => {
    const { game, selected } = fakeGame('L1');
    restoreLastLevel(game, createSettingsStore({ lightLevel: 'normal', lastLevel: 'L3' }));
    expect(selected).toEqual(['L3']);
  });

  it('does nothing when nothing is saved (Level 1 the first time)', () => {
    const { game, selected } = fakeGame('L1');
    restoreLastLevel(game, createSettingsStore());
    expect(selected).toEqual([]);
  });

  it('does nothing when the saved level is already the current one', () => {
    const { game, selected } = fakeGame('L2');
    restoreLastLevel(game, createSettingsStore({ lightLevel: 'normal', lastLevel: 'L2' }));
    expect(selected).toEqual([]);
  });
});

describe('trackLastLevel', () => {
  it('remembers each of the four levels', () => {
    const { game } = fakeGame('L1');
    const settings = createSettingsStore();
    trackLastLevel(game, settings);
    for (const id of ['L2', 'L4', 'L1'] satisfies PresetLevelId[]) {
      game.getState().selectOpponent(id);
      expect(settings.getState().lastLevel).toBe(id);
    }
  });

  it('never remembers the sandbox: the last of the four stays (D53)', () => {
    const { game } = fakeGame('L1');
    const settings = createSettingsStore();
    trackLastLevel(game, settings);
    game.getState().selectOpponent('L3');
    game.getState().selectOpponent('CUSTOM');
    expect(settings.getState().lastLevel).toBe('L3');
  });

  it('stops after unsubscribe', () => {
    const { game } = fakeGame('L1');
    const settings = createSettingsStore();
    const stop = trackLastLevel(game, settings);
    stop();
    game.getState().selectOpponent('L2');
    expect(settings.getState().lastLevel).toBeNull();
  });
});
