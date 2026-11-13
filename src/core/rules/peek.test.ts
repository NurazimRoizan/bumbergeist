import { describe, expect, it } from 'vitest';
import { assertInvariants } from '../state';
import { MAX_PEEK_MISSES } from './peek';
import { stepSimulation } from '../step';
import { addCritter, getCritter, makeState, place } from '../test-utils';

describe('PEEK_HOP', () => {
  it('advances the cursor by 2 and hits an enemy: lock, no turn end, combo +1', () => {
    const s = makeState(['PEEK_HOP', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 10); // head 8 + 2
    const { nextState, eventEffect } = stepSimulation(s);
    expect(getCritter(nextState, 'P-0').probeCursor).toBe(10);
    expect(nextState.species.PLAYER.lockedTargetCritterId).toBe('E-0');
    expect(nextState.comboStepsThisTurn).toBe(1);
    expect(nextState.turnQueue[0]).toBe('P-0'); // same critter continues
    expect(nextState.turnNumber).toBe(0);
    expect(nextState.board[10]?.lastProbedBy).toBe('PLAYER');
    expect(eventEffect).toMatchObject({
      type: 'PEEK_PING', hit: true, cell: 10, targetCritterId: 'E-0', stoleLock: false, comboStep: 1,
      direction: 'RIGHT',
    });
    assertInvariants(nextState);
  });

  it('a hit on a non-head enemy segment still locks that critter', () => {
    const s = makeState(['PEEK_FAR', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 12); // body 12,13,14 - cursor 8 + 5 = 13 lands on the middle segment
    const { nextState } = stepSimulation(s);
    expect(nextState.species.PLAYER.lockedTargetCritterId).toBe('E-0');
  });

  it('a hit revokes the enemy lock ("Boo! Steal") and reports stoleLock', () => {
    const s = makeState(['PEEK_HOP', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 10);
    s.species.ENEMY.lockedTargetCritterId = 'P-0';
    const { nextState, eventEffect } = stepSimulation(s);
    expect(nextState.species.ENEMY.lockedTargetCritterId).toBeNull();
    expect(eventEffect).toMatchObject({ hit: true, stoleLock: true });
  });

  it('revokes the enemy lock even if it is on a different critter of our species', () => {
    const s = makeState(['PEEK_HOP', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 10);
    addCritter(s, 'P-1', 'PLAYER', 40);
    s.species.ENEMY.lockedTargetCritterId = 'P-1';
    expect(stepSimulation(s).nextState.species.ENEMY.lockedTargetCritterId).toBeNull();
  });

  it('misses on an empty cell: ends turn, no lock change', () => {
    const s = makeState(['PEEK_HOP', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    s.species.ENEMY.lockedTargetCritterId = 'P-0';
    const { nextState, eventEffect } = stepSimulation(s);
    expect(eventEffect).toMatchObject({ type: 'PEEK_PING', hit: false, cell: 10, targetCritterId: null });
    expect(nextState.species.PLAYER.lockedTargetCritterId).toBeNull();
    expect(nextState.species.ENEMY.lockedTargetCritterId).toBe('P-0');
    expect(nextState.turnQueue).toEqual(['E-0', 'P-0']);
    expect(nextState.turnNumber).toBe(1);
    expect(getCritter(nextState, 'P-0').status).toBe('SLEEPING');
    expect(nextState.board[10]?.lastProbedBy).toBe('PLAYER');
  });

  it('misses on its own species', () => {
    const s = makeState(['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'], ['PEEK_HOP', 'PEEK_HOP']);
    // player body 8,9,10: cursor 8 -> 10 is its own tail
    const { nextState, eventEffect } = stepSimulation(s);
    expect(eventEffect).toMatchObject({ hit: false });
    expect(nextState.species.PLAYER.lockedTargetCritterId).toBeNull();
  });

  it('misses on a SHIELDED enemy and leaves locks untouched', () => {
    const s = makeState(['PEEK_HOP', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 10);
    getCritter(s, 'E-0').status = 'SHIELDED';
    s.species.ENEMY.lockedTargetCritterId = 'P-0';
    const { nextState, eventEffect } = stepSimulation(s);
    expect(eventEffect).toMatchObject({ hit: false });
    expect(nextState.species.PLAYER.lockedTargetCritterId).toBeNull();
    expect(nextState.species.ENEMY.lockedTargetCritterId).toBe('P-0');
  });
});

describe('PEEK_FAR', () => {
  it('advances by 5 and wraps around the ring end', () => {
    const s = makeState(['PEEK_FAR', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'P-0', 62);
    place(s, 'E-0', 3); // 62 + 5 = 67 -> 3
    const { nextState } = stepSimulation(s);
    expect(getCritter(nextState, 'P-0').probeCursor).toBe(3);
    expect(nextState.species.PLAYER.lockedTargetCritterId).toBe('E-0');
  });

  it('accumulates the cursor across turns', () => {
    let s = makeState(['PEEK_FAR', 'PEEK_FAR'], ['PEEK_HOP', 'PEEK_HOP']);
    s = stepSimulation(s).nextState; // P: 8 -> 13
    s = stepSimulation(s).nextState; // E
    s = stepSimulation(s).nextState; // P: 13 -> 18
    expect(getCritter(s, 'P-0').probeCursor).toBe(18);
  });
});

describe('PEEK_SPIN', () => {
  it('hits an enemy in a neighbor cell and moves the cursor there', () => {
    const s = makeState(['PEEK_SPIN', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 16); // head 8 + 8 = South
    const { nextState, eventEffect } = stepSimulation(s);
    expect(getCritter(nextState, 'P-0').probeCursor).toBe(16);
    expect(nextState.species.PLAYER.lockedTargetCritterId).toBe('E-0');
    expect(eventEffect).toMatchObject({ hit: true, cell: 16 });
  });

  it('finds an enemy to the West; on the torus the left neighbor of column 0 is column 7 of the same row', () => {
    // v1 (ring) looked at head - 1 = 7, the last cell of the row ABOVE. v2 wraps inside row 1: 8 -> 15.
    const s = makeState(['PEEK_SPIN', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 14); // body 14,15
    const { eventEffect } = stepSimulation(s);
    expect(eventEffect).toMatchObject({ hit: true, cell: 15, direction: null });
  });

  it('checks UP, RIGHT, DOWN, LEFT in that order', () => {
    const s = makeState(['PEEK_SPIN', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 16); // DOWN neighbor of head 8
    addCritter(s, 'E-1', 'ENEMY', 0); // UP neighbor of head 8
    expect(stepSimulation(s).eventEffect).toMatchObject({ hit: true, cell: 0 });
  });

  it('defaults to North (head - 8) and misses when no enemy is adjacent', () => {
    const s = makeState(['PEEK_SPIN', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    const { nextState, eventEffect } = stepSimulation(s);
    expect(eventEffect).toMatchObject({ hit: false, cell: 0 });
    expect(getCritter(nextState, 'P-0').probeCursor).toBe(0);
  });

  it('wraps North from the top row', () => {
    const s = makeState(['PEEK_SPIN', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'P-0', 3);
    const { eventEffect } = stepSimulation(s);
    expect(eventEffect).toMatchObject({ hit: false, cell: 59 });
  });

  it('still selects a shielded enemy neighbor (spec-literal) and therefore misses', () => {
    const s = makeState(['PEEK_SPIN', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 16);
    getCritter(s, 'E-0').status = 'SHIELDED';
    const { eventEffect, nextState } = stepSimulation(s);
    expect(eventEffect).toMatchObject({ hit: false, cell: 16 });
    expect(nextState.species.PLAYER.lockedTargetCritterId).toBeNull();
  });
});

describe('a Peek stops repeating when the search is pointless', () => {
  const missingState = () => makeState(['PEEK_HOP', 'BOOT_CHASE', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);

  it('counts misses in a row and gives up after MAX_PEEK_MISSES, moving on to the next sticker', () => {
    const s = missingState();
    const p = getCritter(s, 'P-0');
    p.missStreak = MAX_PEEK_MISSES - 2;
    const first = stepSimulation(s).nextState; // miss: streak = MAX - 1, still searching
    expect(getCritter(first, 'P-0')).toMatchObject({ missStreak: MAX_PEEK_MISSES - 1, pc: 0 });

    const edge = missingState();
    getCritter(edge, 'P-0').missStreak = MAX_PEEK_MISSES - 1;
    const gaveUp = stepSimulation(edge).nextState; // this miss is the last one
    expect(getCritter(gaveUp, 'P-0')).toMatchObject({ missStreak: 0, pc: 1 });
    assertInvariants(gaveUp);
  });

  it('a hit resets the streak', () => {
    const s = missingState();
    place(s, 'E-0', 10);
    getCritter(s, 'P-0').missStreak = 5;
    expect(getCritter(stepSimulation(s).nextState, 'P-0').missStreak).toBe(0);
  });

  it('does not repeat a missed Peek while an enemy is already spotted (the lock stays)', () => {
    const s = missingState();
    s.species.PLAYER.lockedTargetCritterId = 'E-0';
    const after = stepSimulation(s).nextState; // P peeks the empty cell 10: a miss
    expect(getCritter(after, 'P-0').pc).toBe(1);
    expect(after.species.PLAYER.lockedTargetCritterId).toBe('E-0');
  });
});

describe('missed Peek keeps its belt slot', () => {
  it('a miss leaves pc on the Peek; a hit advances to the next sticker', () => {
    const miss = stepSimulation(makeState(['PEEK_HOP', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP'])).nextState;
    expect(getCritter(miss, 'P-0').pc).toBe(0);

    const s = makeState(['PEEK_HOP', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 10);
    const hit = stepSimulation(s).nextState;
    expect(getCritter(hit, 'P-0').pc).toBe(1);
  });

  it('retries the Peek next turn instead of fizzling a Bonk, then bonks after the hit', () => {
    let s = makeState(['PEEK_HOP', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 12); // HOP cursor: 8 -> 10 (miss) -> 12 (hit)
    s = stepSimulation(s).nextState; // P misses at 10, stays on the Peek
    s = stepSimulation(s).nextState; // E acts
    expect(getCritter(s, 'P-0').pc).toBe(0);
    s = stepSimulation(s).nextState; // P peeks again: hits at 12 and continues
    expect(s.species.PLAYER.lockedTargetCritterId).toBe('E-0');
    s = stepSimulation(s).nextState; // same turn: bonk
    expect(s.winner).toBe('PLAYER');
  });

  it('wraps the rewind correctly on a Peek in slot 0 of the belt', () => {
    const s = makeState(['PEEK_FAR', 'PEEK_FAR', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    expect(getCritter(stepSimulation(s).nextState, 'P-0').pc).toBe(0);
  });

  it('a miss on a later slot rewinds to that slot, not slot 0', () => {
    const s = makeState(['SHELL_HIDE', 'PEEK_HOP', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    let n = stepSimulation(s).nextState; // shell
    n = stepSimulation(n).nextState; // E
    n = stepSimulation(n).nextState; // P peek misses
    expect(getCritter(n, 'P-0').pc).toBe(1);
  });
});

describe('combo guardrail', () => {
  it('caps a belt of only Peeks at 6 hits, then ends the turn', () => {
    let s = makeState(['PEEK_SPIN', 'PEEK_SPIN'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 16); // permanently adjacent South
    for (let i = 1; i <= 5; i++) {
      s = stepSimulation(s).nextState;
      expect(s.comboStepsThisTurn).toBe(i);
      expect(s.turnQueue[0]).toBe('P-0');
      expect(s.turnNumber).toBe(0);
    }
    s = stepSimulation(s).nextState; // 6th hit
    expect(s.turnQueue[0]).toBe('E-0');
    expect(s.comboStepsThisTurn).toBe(0);
    expect(s.turnNumber).toBe(1);
    expect(getCritter(s, 'P-0').status).toBe('SLEEPING');
    assertInvariants(s);
  });

  it('a miss after hits ends the turn and resets the combo', () => {
    let s = makeState(['PEEK_HOP', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 10);
    s = stepSimulation(s).nextState; // hit at 10
    expect(s.comboStepsThisTurn).toBe(1);
    s = stepSimulation(s).nextState; // 12: miss
    expect(s.turnQueue[0]).toBe('E-0');
    expect(s.comboStepsThisTurn).toBe(0);
  });
});

describe('directional Peeks (v2)', () => {
  const hop = (direction: 'UP' | 'RIGHT' | 'DOWN' | 'LEFT') =>
    makeState([{ type: 'PEEK_HOP', direction }, 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
  const far = (direction: 'UP' | 'RIGHT' | 'DOWN' | 'LEFT') =>
    makeState([{ type: 'PEEK_FAR', direction }, 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);

  // The cursor walks the scan order ("reading order"): rows for RIGHT/LEFT, columns for DOWN/UP.
  // Head is 8 (row 1, col 0), so scan position 8 for rows and 1 for columns.
  it.each([
    ['RIGHT', 10, 10],
    ['LEFT', 6, 5],
    ['DOWN', 24, 24], // column 0, row 3
    ['UP', 55, 54], // column-major position 1 - 2 wraps to the end of the scan (parity switch), cell 55
  ] as const)('PEEK_HOP %s probes cell %i and hits an enemy there', (direction, cell, enemyHead) => {
    const s = hop(direction);
    place(s, 'E-0', enemyHead); // body enemyHead, enemyHead + 1
    const { nextState, eventEffect } = stepSimulation(s);
    expect(getCritter(nextState, 'P-0').probeCursor).toBe(cell);
    expect(eventEffect).toMatchObject({ type: 'PEEK_PING', hit: true, cell, direction });
    expect(nextState.species.PLAYER.lockedTargetCritterId).toBe('E-0');
    assertInvariants(nextState);
  });

  it.each([
    ['RIGHT', 13],
    ['LEFT', 3],
    ['DOWN', 48], // column-major position 1 + 5 = 6: column 0, row 6
    ['UP', 39], // position 1 - 5 = -4 -> 60: column 7, row 4
  ] as const)('PEEK_FAR %s moves the cursor 5 along the scan', (direction, expected) => {
    const { nextState } = stepSimulation(far(direction));
    expect(getCritter(nextState, 'P-0').probeCursor).toBe(expected);
  });

  it('a miss reports the direction and keeps the belt slot', () => {
    const { nextState, eventEffect } = stepSimulation(hop('DOWN'));
    expect(eventEffect).toMatchObject({ hit: false, direction: 'DOWN' });
    expect(getCritter(nextState, 'P-0').pc).toBe(0);
  });

  it('a repeated Frog Peek sweeps the whole board, including cells v1 could never reach', () => {
    // v1: from head 8 the +2 cursor only ever visited even cells. Now 64 hops visit all 64.
    for (const direction of ['UP', 'RIGHT', 'DOWN', 'LEFT'] as const) {
      const s = makeState(
        [{ type: 'PEEK_HOP', direction }, { type: 'PEEK_HOP', direction }],
        ['SHELL_HIDE', 'SHELL_HIDE'],
      );
      s.maxRounds = 1000; // the default 60-round limit would stop the match after 60 probes
      const probed = new Set<number>();
      let state = s;
      for (let i = 0; i < 64 * 2 + 4 && probed.size < 64; i++) {
        const { nextState, eventEffect } = stepSimulation(state);
        if (eventEffect.type === 'PEEK_PING') probed.add(eventEffect.cell);
        state = nextState;
      }
      // The Enemy's own cells and the Player's body still count as probed cells (they are misses).
      expect(probed.size).toBe(64);
    }
  });
});

describe('adjustable Peek patience (species.maxPeekMisses)', () => {
  it('a patience of 1 never repeats a missed Peek', () => {
    const s = makeState(['PEEK_HOP', 'BOOT_CHASE', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    s.species.PLAYER.maxPeekMisses = 1;
    expect(getCritter(stepSimulation(s).nextState, 'P-0')).toMatchObject({ pc: 1, missStreak: 0 });
  });

  it('a patience of 3 repeats twice, then moves on at the third miss', () => {
    let s = makeState(['PEEK_HOP', 'BOOT_CHASE', 'BONK_HAMMER'], ['SHELL_HIDE', 'SHELL_HIDE']);
    s.species.PLAYER.maxPeekMisses = 3;
    const seen: Array<[number, number]> = [];
    for (let i = 0; i < 3; i++) {
      s = stepSimulation(s).nextState; // P misses
      const p = getCritter(s, 'P-0');
      seen.push([p.pc, p.missStreak]);
      s = stepSimulation(s).nextState; // E acts
    }
    expect(seen).toEqual([[0, 1], [0, 2], [1, 0]]);
  });
});