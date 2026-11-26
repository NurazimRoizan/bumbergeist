import { describe, expect, it } from 'vitest';
import { assertInvariants } from '../state';
import { MAX_PEEK_MISSES, peekCell } from './peek';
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
    expect(eventEffect).toMatchObject({ hit: false, blockedByShield: true });
    expect(nextState.species.PLAYER.lockedTargetCritterId).toBeNull();
    expect(nextState.species.ENEMY.lockedTargetCritterId).toBe('P-0');
  });

  it('flags blockedByShield only for a shielded enemy, not for an empty tile, a hit or an own shielded Critter', () => {
    const empty = makeState(['PEEK_HOP', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    const emptyEffect = stepSimulation(empty).eventEffect;
    expect(emptyEffect).toMatchObject({ hit: false });
    expect('blockedByShield' in emptyEffect && emptyEffect.blockedByShield).toBeFalsy();

    const hit = makeState(['PEEK_HOP', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    place(hit, 'E-0', 10);
    const hitEffect = stepSimulation(hit).eventEffect;
    expect(hitEffect).toMatchObject({ hit: true });
    expect('blockedByShield' in hitEffect && hitEffect.blockedByShield).toBeFalsy();

    const own = makeState(['PEEK_HOP', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    addCritter(own, 'P-1', 'PLAYER', 10);
    getCritter(own, 'P-1').status = 'SHIELDED';
    const ownEffect = stepSimulation(own).eventEffect;
    expect(ownEffect).toMatchObject({ hit: false });
    expect('blockedByShield' in ownEffect && ownEffect.blockedByShield).toBeFalsy();
  });
});

describe('PEEK_FAR', () => {
  it('looks 5 tiles from the head and wraps round the end of the row', () => {
    const s = makeState(['PEEK_FAR', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'P-0', 62); // row 7, column 6: 5 tiles right is column 11 -> 3 on the same row
    place(s, 'E-0', 59);
    const { nextState } = stepSimulation(s);
    expect(getCritter(nextState, 'P-0').probeCursor).toBe(59);
    expect(nextState.species.PLAYER.lockedTargetCritterId).toBe('E-0');
  });

  it('looks 5 tiles further on every miss in a row, always from the head (requirement 2.3)', () => {
    let s = makeState(['PEEK_FAR', 'PEEK_FAR'], ['PEEK_HOP', 'PEEK_HOP']);
    s = stepSimulation(s).nextState; // P: head 8 + 5 = 13 (a miss, so the belt repeats this slot)
    expect(getCritter(s, 'P-0').probeCursor).toBe(13);
    s = stepSimulation(s).nextState; // E
    s = stepSimulation(s).nextState; // P again: head 8 + 10 -> column 2 of row 1 = 10
    expect(getCritter(s, 'P-0').probeCursor).toBe(10);
  });

  it('a Far Peek sweeps all 8 tiles of its line in 8 tries (5 and 8 share no factor)', () => {
    let s = makeState(['PEEK_FAR', 'SHELL_HIDE'], ['SHELL_HIDE', 'SHELL_HIDE']);
    getCritter(s, 'P-0').bodyCells = [8, 9]; // facing left: head 8, row 1, column 0
    s.species.PLAYER.maxPeekMisses = 16;
    const seen: number[] = [];
    for (let i = 0; i < 8; i++) {
      const { nextState, eventEffect } = stepSimulation(s);
      if (eventEffect.type === 'PEEK_PING') seen.push(eventEffect.cell);
      s = stepSimulation(nextState).nextState; // E
    }
    expect(seen).toEqual([13, 10, 15, 12, 9, 14, 11, 8]);
    expect(new Set(seen).size).toBe(8);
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
    place(s, 'E-0', 12); // after 5 misses the Frog Peek looks 12 tiles from the head: column 4 of row 1 = 12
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
    place(s, 'E-0', 12); // HOP looks at 10 first (head 8 + 2: a miss), then at 12 (head 8 + 4: a hit)
    s = stepSimulation(s).nextState; // P misses at 10, stays on the Peek
    s = stepSimulation(s).nextState; // E acts
    expect(getCritter(s, 'P-0').pc).toBe(0);
    s = stepSimulation(s).nextState; // P peeks again, 2 tiles further: hits at 12 and continues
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
    let s = makeState([{ type: 'PEEK_HOP', direction: 'RIGHT' }, { type: 'PEEK_HOP', direction: 'DOWN' }], ['PEEK_HOP', 'PEEK_HOP']);
    place(s, 'E-0', 10);
    s = stepSimulation(s).nextState; // hit at 10
    expect(s.comboStepsThisTurn).toBe(1);
    s = stepSimulation(s).nextState; // DOWN looks at 24: miss
    expect(s.turnQueue[0]).toBe('E-0');
    expect(s.comboStepsThisTurn).toBe(0);
  });
});

describe('directional Peeks (v2)', () => {
  const hop = (direction: 'UP' | 'RIGHT' | 'DOWN' | 'LEFT') =>
    makeState([{ type: 'PEEK_HOP', direction }, 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);
  const far = (direction: 'UP' | 'RIGHT' | 'DOWN' | 'LEFT') =>
    makeState([{ type: 'PEEK_FAR', direction }, 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);

  // A peek looks in a straight line from the head, wrapping inside its row or column (requirement 1.1).
  // Head is 8 (row 1, column 0).
  it.each([
    ['RIGHT', 10, 10],
    ['LEFT', 14, 14], // column 0 - 2 wraps to column 6
    ['DOWN', 24, 24], // row 3
    ['UP', 56, 56], // row 1 - 2 wraps to row 7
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
    ['LEFT', 11], // column 0 - 5 wraps to column 3
    ['DOWN', 48], // row 1 + 5 = row 6
    ['UP', 32], // row 1 - 5 wraps to row 4
  ] as const)('PEEK_FAR %s looks 5 tiles from the head', (direction, expected) => {
    const { nextState } = stepSimulation(far(direction));
    expect(getCritter(nextState, 'P-0').probeCursor).toBe(expected);
  });

  it('a miss reports the direction and keeps the belt slot', () => {
    const { nextState, eventEffect } = stepSimulation(hop('DOWN'));
    expect(eventEffect).toMatchObject({ hit: false, direction: 'DOWN' });
    expect(getCritter(nextState, 'P-0').pc).toBe(0);
  });

  it('a repeated Frog Peek looks 2 tiles further each try, in every direction (requirement 2.3)', () => {
    const expected = {
      RIGHT: [10, 12, 14, 8],
      LEFT: [14, 12, 10, 8],
      DOWN: [24, 40, 56, 8],
      UP: [56, 40, 24, 8],
    } as const;
    for (const direction of ['UP', 'RIGHT', 'DOWN', 'LEFT'] as const) {
      let s = makeState(
        [{ type: 'PEEK_HOP', direction }, { type: 'PEEK_HOP', direction }],
        ['SHELL_HIDE', 'SHELL_HIDE'],
      );
      const looked: number[] = [];
      for (let i = 0; i < 4; i++) {
        const { nextState, eventEffect } = stepSimulation(s);
        if (eventEffect.type === 'PEEK_PING') looked.push(eventEffect.cell);
        s = stepSimulation(nextState).nextState; // E
      }
      expect(looked, direction).toEqual(expected[direction]);
    }
  });

  it('reports the distance it looked, and none for a Dizzy Peek', () => {
    const frog = stepSimulation(makeState(['PEEK_HOP', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']));
    expect(frog.eventEffect).toMatchObject({ type: 'PEEK_PING', distance: 2 });
    const spin = stepSimulation(makeState(['PEEK_SPIN', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']));
    expect(spin.eventEffect).not.toHaveProperty('distance');
  });

  it('starts again from the first step when the belt moves on: after giving up, and after a hit', () => {
    // Patience 3: tries at 2, 4 and 6 tiles, then the belt moves on to the Shell; the next trip round starts at 2 again.
    let s = makeState(['PEEK_HOP', 'SHELL_HIDE'], ['SHELL_HIDE', 'SHELL_HIDE']);
    s.species.PLAYER.maxPeekMisses = 3;
    const cells: number[] = [];
    for (let i = 0; i < 6; i++) {
      const { nextState, eventEffect } = stepSimulation(s);
      if (eventEffect.type === 'PEEK_PING') cells.push(eventEffect.cell);
      s = stepSimulation(nextState).nextState; // E
    }
    // P: peek 10, peek 12, peek 14 (gives up), shell, then the next trip: peek 10 again.
    expect(cells.slice(0, 3)).toEqual([10, 12, 14]);
    expect(getCritter(s, 'P-0').missStreak).toBeLessThan(3);

    // A hit after two misses: the next Peek slot of the same turn starts at its own first step.
    const h = makeState([{ type: 'PEEK_HOP', direction: 'RIGHT' }, { type: 'PEEK_HOP', direction: 'DOWN' }], ['PEEK_HOP', 'PEEK_HOP']); // not a Shell: a shielded enemy cannot be spotted
    place(h, 'E-0', 12); // row 1, column 4: the third RIGHT try (head 8 + 6 = 14) misses, the second (12) hits
    let t2 = stepSimulation(h).nextState; // 10: miss
    t2 = stepSimulation(t2).nextState; // E
    const hit = stepSimulation(t2); // 12: hit, the turn goes on
    expect(hit.eventEffect).toMatchObject({ hit: true, cell: 12, distance: 4 });
    const next = stepSimulation(hit.nextState); // the DOWN Peek: its own first step, 2 tiles down = 24
    expect(next.eventEffect).toMatchObject({ type: 'PEEK_PING', cell: 24, distance: 2 });
  });

  it('follows the head: after a Rocket Hop the same Peek looks at a different tile', () => {
    let s = makeState(
      [{ type: 'BOOT_SLIDE', direction: 'UP' }, { type: 'PEEK_FAR', direction: 'RIGHT' }],
      ['SHELL_HIDE', 'SHELL_HIDE'],
    );
    s = stepSimulation(s).nextState; // P hops up: head 8 -> 0
    s = stepSimulation(s).nextState; // E
    const { eventEffect } = stepSimulation(s); // P: Far Peek RIGHT from head 0 -> column 5 of row 0 = 5 (from head 8 it would be 13)
    expect(eventEffect).toMatchObject({ type: 'PEEK_PING', cell: 5 });
  });

  it('the peek cell is a pure function of the head, the direction and the distance', () => {
    const critter = makeState(['PEEK_HOP', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']).critters['P-0']!;
    expect(peekCell(critter, 'RIGHT', 2)).toBe(10);
    expect(peekCell(critter, 'LEFT', 5)).toBe(11);
    expect(peekCell(critter, 'UP', 2)).toBe(56);
    expect(peekCell(critter, 'DOWN', 5)).toBe(48);
    critter.probeCursor = 40; // earlier peeks leave no trace on the next one
    expect(peekCell(critter, 'RIGHT', 2)).toBe(10);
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

describe('own tries per slot (per-sticker-patience)', () => {
  const missStreaks = (belt: Parameters<typeof makeState>[0], steps: number): Array<[number, number]> => {
    let s = makeState(belt, ['SHELL_HIDE', 'SHELL_HIDE']);
    const seen: Array<[number, number]> = [];
    for (let i = 0; i < steps; i++) {
      s = stepSimulation(s).nextState; // P misses or moves on
      const p = getCritter(s, 'P-0');
      seen.push([p.pc, p.missStreak]);
      s = stepSimulation(s).nextState; // E acts
    }
    return seen;
  };

  it("the slot's own tries beat the species default", () => {
    const own = [{ type: 'PEEK_HOP' as const, direction: 'RIGHT' as const, patience: 2 }, 'BOOT_CHASE' as const, 'BONK_HAMMER' as const];
    expect(missStreaks(own, 2)).toEqual([[0, 1], [1, 0]]);
    expect(missStreaks(['PEEK_HOP', 'BOOT_CHASE', 'BONK_HAMMER'], 2)).toEqual([[0, 1], [0, 2]]);
  });

  it('two peek slots on one belt give up after their own number of misses', () => {
    const belt = [
      { type: 'PEEK_HOP' as const, direction: 'RIGHT' as const, patience: 2 },
      { type: 'PEEK_FAR' as const, direction: 'RIGHT' as const, patience: 3 },
      'BONK_HAMMER' as const,
    ];
    // Slot 0 repeats once, gives up at its 2nd miss (count back to 0); slot 1 repeats twice, gives up at its 3rd.
    expect(missStreaks(belt, 5)).toEqual([[0, 1], [1, 0], [1, 1], [1, 2], [2, 0]]);
  });

  it('a belt with no own tries plays exactly like one with the default written on every peek', () => {
    const plain = missStreaks(['PEEK_HOP', 'PEEK_SPIN', 'BONK_HAMMER'], 20);
    const explicit = missStreaks(
      [{ type: 'PEEK_HOP', direction: 'RIGHT', patience: 8 }, { type: 'PEEK_SPIN', direction: 'UP', patience: 8 }, 'BONK_HAMMER'],
      20,
    );
    expect(explicit).toEqual(plain);
  });
});
