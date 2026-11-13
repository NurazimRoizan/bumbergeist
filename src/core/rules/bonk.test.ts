import { describe, expect, it } from 'vitest';
import { assertInvariants } from '../state';
import { stepSimulation } from '../step';
import { addCritter, getCritter, makeState, place } from '../test-utils';

describe('BONK_HAMMER', () => {
  it('kills the locked target: clears cells, marks DEAD, leaves the queue, clears lock', () => {
    const s = makeState(['BONK_HAMMER', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 10); // within the Bonk reach of the Player head (8)
    addCritter(s, 'E-1', 'ENEMY', 30); // keep the enemy species alive
    s.species.PLAYER.lockedTargetCritterId = 'E-0';
    const { nextState, eventEffect } = stepSimulation(s);

    expect(eventEffect).toEqual({
      type: 'HAMMER_SMASH', critterId: 'P-0', targetCritterId: 'E-0', cells: [10, 11, 12],
    });
    expect(getCritter(nextState, 'E-0').status).toBe('DEAD');
    for (const c of [10, 11, 12]) {
      expect(nextState.board[c]).toMatchObject({ occupantCritterId: null, occupantSpecies: null, isHead: false });
    }
    expect(nextState.turnQueue).not.toContain('E-0');
    expect(nextState.species.PLAYER.lockedTargetCritterId).toBeNull();
    expect(nextState.winner).toBeNull(); // E-1 still lives
    expect(nextState.turnQueue[0]).toBe('E-1'); // turn ended, P rotated back
    assertInvariants(nextState);
  });

  it('wins by total knockout when the last enemy dies', () => {
    const s = makeState(['BONK_HAMMER', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 10);
    s.species.PLAYER.lockedTargetCritterId = 'E-0';
    const { nextState } = stepSimulation(s);
    expect(nextState.winner).toBe('PLAYER');
    assertInvariants(nextState);
    expect(stepSimulation(nextState).nextState).toEqual(nextState);
  });

  it('fizzles with no lock: harmless, ends turn', () => {
    const s = makeState(['BONK_HAMMER', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP']);
    const { nextState, eventEffect } = stepSimulation(s);
    expect(eventEffect).toEqual({ type: 'BONK_FIZZLE', critterId: 'P-0', reason: 'NO_LOCK', targetCell: null });
    expect(getCritter(nextState, 'E-0').status).not.toBe('DEAD');
    expect(nextState.turnQueue).toEqual(['E-0', 'P-0']);
    expect(nextState.turnNumber).toBe(1);
  });

  it('fizzles and clears a stale lock on an already-dead target', () => {
    const s = makeState(['BONK_HAMMER', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP']);
    addCritter(s, 'E-1', 'ENEMY', 30);
    getCritter(s, 'E-1').status = 'DEAD';
    s.turnQueue = s.turnQueue.filter((id) => id !== 'E-1');
    s.board[30]!.occupantCritterId = null;
    s.board[30]!.occupantSpecies = null;
    s.board[30]!.isHead = false;
    s.board[31]!.occupantCritterId = null;
    s.board[31]!.occupantSpecies = null;
    s.species.PLAYER.lockedTargetCritterId = 'E-1';
    const { nextState, eventEffect } = stepSimulation(s);
    expect(eventEffect.type).toBe('BONK_FIZZLE');
    expect(nextState.species.PLAYER.lockedTargetCritterId).toBeNull();
    assertInvariants(nextState);
  });

  it('does not touch the enemy lock held on us', () => {
    const s = makeState(['BONK_HAMMER', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP', 'PEEK_HOP']);
    addCritter(s, 'E-1', 'ENEMY', 30);
    s.species.PLAYER.lockedTargetCritterId = 'E-0';
    s.species.ENEMY.lockedTargetCritterId = 'P-0';
    expect(stepSimulation(s).nextState.species.ENEMY.lockedTargetCritterId).toBe('P-0');
  });

  describe('range (BONK_RANGE = 3, walking distance on the torus)', () => {
    const bonkAt = (enemyHead: number) => {
      const s = makeState(['BONK_HAMMER', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP']);
      place(s, 'E-0', enemyHead);
      s.species.PLAYER.lockedTargetCritterId = 'E-0';
      return stepSimulation(s);
    };

    it('reaches exactly 3 tiles away', () => {
      // Player head 8 (row 1, col 0); head 11 is 3 columns away.
      expect(bonkAt(11).eventEffect.type).toBe('HAMMER_SMASH');
    });

    it('whiffs at 4 tiles, keeps the lock and ends the turn', () => {
      // Enemy tiles 20 and 21 (row 2) are 5 and 4 tiles from the Player head 8; the nearest, 21, is too far.
      const { nextState, eventEffect } = bonkAt(20);
      expect(eventEffect).toEqual({ type: 'BONK_FIZZLE', critterId: 'P-0', reason: 'OUT_OF_RANGE', targetCell: 21 });
      expect(nextState.species.PLAYER.lockedTargetCritterId).toBe('E-0');
      expect(getCritter(nextState, 'E-0').status).not.toBe('DEAD');
      expect(nextState.turnQueue).toEqual(['E-0', 'P-0']);
      assertInvariants(nextState);
    });

    it('measures to the nearest tile of the body, not the head', () => {
      // The Enemy head is 5 away, but its tail (the second tile) is 4... place so one tile is in reach.
      const s = makeState(['BONK_HAMMER', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP', 'PEEK_HOP']);
      place(s, 'E-0', 16); // row 2, cols 0..2 -> the tile at col 0 is 1 row from the Player head
      s.species.PLAYER.lockedTargetCritterId = 'E-0';
      expect(stepSimulation(s).eventEffect.type).toBe('HAMMER_SMASH');
    });

    it('takes the short way round the board edge', () => {
      // Row 2, last column: the second tile wraps to column 0, 1 row below the Player head.
      expect(bonkAt(23).eventEffect.type).toBe('HAMMER_SMASH');
    });
  });

  it('works end to end: peek, then bonk in the next step of the same turn', () => {
    let s = makeState(['PEEK_HOP', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 10);
    s = stepSimulation(s).nextState; // hit
    s = stepSimulation(s).nextState; // bonk
    expect(s.winner).toBe('PLAYER');
  });
});
