import { describe, expect, it } from 'vitest';
import { parseBeltKey } from './beltModel';
import { createClock } from './clock';
import {
  selectBeltKey,
  selectBeltKeyOf,
  selectBeltLengthOf,
  selectFacingOf,
  selectHasHammerOf,
  selectMatchId,
  selectNextSlotOf,
  selectBeltLength,
  selectFinishReason,
  selectHasHammer,
  selectLockHolder,
  selectMaxRounds,
  selectNextSlot,
  selectOpponentId,
  selectPlayback,
  selectRound,
  selectSpeed,
  selectTiles,
  selectWinner,
} from './selectors';
import { createGameStore } from './useGameStore';

const fresh = () => createGameStore(createClock());

describe('selectors', () => {
  it('read the initial store state as primitives', () => {
    const s = fresh().getState();
    expect(selectRound(s)).toBe(0);
    expect(selectMaxRounds(s)).toBe(60);
    expect(selectWinner(s)).toBeNull();
    expect(selectPlayback(s)).toBe('idle');
    expect(selectSpeed(s)).toBe(1);
    expect(selectOpponentId(s)).toBe('L1');
    expect(selectLockHolder(s)).toBe('NONE');
    expect(selectFinishReason(s)).toBeNull();
  });

  it('selectTiles counts living tiles per species and follows belt edits', () => {
    const store = fresh();
    expect(selectTiles('PLAYER')(store.getState())).toBe(3);
    expect(selectTiles('ENEMY')(store.getState())).toBe(3);
    store.getState().addSticker('PEEK_FAR');
    expect(selectTiles('PLAYER')(store.getState())).toBe(4);
  });

  it('selectLockHolder reports whichever species holds the lock', () => {
    const store = fresh();
    const base = store.getState();
    const withLock = (player: string | null, enemy: string | null) => ({
      ...base,
      sim: {
        ...base.sim,
        species: {
          PLAYER: { ...base.sim.species.PLAYER, lockedTargetCritterId: player },
          ENEMY: { ...base.sim.species.ENEMY, lockedTargetCritterId: enemy },
        },
      },
    });
    expect(selectLockHolder(withLock('E-0', null))).toBe('PLAYER');
    expect(selectLockHolder(withLock(null, 'P-0'))).toBe('ENEMY');
    expect(selectLockHolder(withLock(null, null))).toBe('NONE');
  });

  it('selectFinishReason distinguishes knockout from time limit', () => {
    const base = fresh().getState();
    const mk = (winner: 'PLAYER' | 'DRAW' | null, round: number) => ({
      ...base,
      sim: { ...base.sim, winner, roundNumber: round },
    });
    expect(selectFinishReason(mk('PLAYER', 20))).toBe('KNOCKOUT');
    expect(selectFinishReason(mk('PLAYER', 60))).toBe('TIME_LIMIT');
    expect(selectFinishReason(mk('DRAW', 60))).toBe('TIME_LIMIT');
    expect(selectFinishReason(mk(null, 60))).toBeNull();
  });

  it('a finished match reports a winner and a reason', () => {
    const store = fresh();
    for (let i = 0; i < 20000 && store.getState().playback !== 'finished'; i++) store.getState().step();
    const s = store.getState();
    expect(selectWinner(s)).not.toBeNull();
    expect(selectFinishReason(s)).not.toBeNull();
    expect(selectPlayback(s)).toBe('finished');
  });

  describe('belt selectors', () => {
    it('read the default belt', () => {
      const s = fresh().getState();
      expect(selectBeltKey(s)).toBe('PEEK_HOP:RIGHT,BONK_HAMMER,CLONE_EGG:RIGHT');
      expect(selectBeltLength(s)).toBe(3);
      expect(selectHasHammer(s)).toBe(true);
      expect(selectNextSlot(s)).toBe(0);
    });

    it('follow addSticker and removeStickerAt', () => {
      const store = fresh();
      store.getState().addSticker('PEEK_FAR');
      expect(parseBeltKey(selectBeltKey(store.getState())).map((e) => e.type)).toEqual(['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG', 'PEEK_FAR']);
      expect(selectBeltLength(store.getState())).toBe(4);
      store.getState().removeStickerAt(1);
      expect(selectHasHammer(store.getState())).toBe(false);
      expect(selectBeltLength(store.getState())).toBe(3);
    });

    it('selectNextSlot moves with the match and stays inside the belt', () => {
      const store = fresh();
      for (let i = 0; i < 40; i++) {
        store.getState().step();
        const slot = selectNextSlot(store.getState());
        expect(slot).toBeGreaterThanOrEqual(-1);
        expect(slot).toBeLessThan(selectBeltLength(store.getState()));
      }
    });
  });

  describe('per-species belt selectors', () => {
    it('read the Enemy belt of the preset opponent', () => {
      const s = fresh().getState();
      expect(selectBeltKeyOf('ENEMY')(s)).toBe('PEEK_HOP:RIGHT,SHELL_HIDE,CLONE_EGG:RIGHT');
      expect(selectBeltLengthOf('ENEMY')(s)).toBe(3);
      expect(selectHasHammerOf('ENEMY')(s)).toBe(false); // Level 1 forgot its hammer
      expect(selectNextSlotOf('ENEMY')(s)).toBe(0);
    });

    it('the PLAYER factories equal the Player shortcuts', () => {
      const store = fresh();
      store.getState().addSticker('PEEK_SPIN');
      const s = store.getState();
      expect(selectBeltKeyOf('PLAYER')(s)).toBe(selectBeltKey(s));
      expect(selectBeltLengthOf('PLAYER')(s)).toBe(4);
    });

    it('follow the custom Enemy belt', () => {
      const store = fresh();
      store.getState().selectOpponent('CUSTOM');
      store.getState().setSpeciesBelt('ENEMY', ['PEEK_FAR', 'BONK_HAMMER', 'CLONE_EGG', 'SHELL_HIDE']);
      const s = store.getState();
      expect(selectBeltLengthOf('ENEMY')(s)).toBe(4);
      expect(selectHasHammerOf('ENEMY')(s)).toBe(true);
    });

    it('selectMatchId follows resets', () => {
      const store = fresh();
      expect(selectMatchId(store.getState())).toBe(0);
      store.getState().reset();
      expect(selectMatchId(store.getState())).toBe(1);
    });
  });

  describe('direction-aware selectors (v2)', () => {
    it('the belt key changes when only a direction changes', () => {
      const store = fresh();
      const before = selectBeltKey(store.getState());
      store.getState().setPlayerBelt([
        { type: 'PEEK_HOP', direction: 'DOWN' },
        { type: 'BONK_HAMMER', direction: 'UP' },
        { type: 'CLONE_EGG', direction: 'RIGHT' },
      ]);
      expect(selectBeltKey(store.getState())).toBe('PEEK_HOP:DOWN,BONK_HAMMER,CLONE_EGG:RIGHT');
      expect(selectBeltKey(store.getState())).not.toBe(before);
    });

    it('selectFacingOf follows setFacing', () => {
      const store = fresh();
      expect(selectFacingOf('PLAYER')(store.getState())).toBe('LEFT');
      store.getState().selectOpponent('CUSTOM'); // facing can only be changed in the sandbox
    store.getState().setFacing('PLAYER', 'DOWN');
      expect(selectFacingOf('PLAYER')(store.getState())).toBe('DOWN');
      expect(selectFacingOf('ENEMY')(store.getState())).toBe('LEFT');
    });
  });
});
