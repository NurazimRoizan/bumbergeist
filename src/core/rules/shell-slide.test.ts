import { describe, expect, it } from 'vitest';
import { assertInvariants } from '../state';
import { stepSimulation } from '../step';
import { getCritter, makeState, place } from '../test-utils';

describe('SHELL_HIDE', () => {
  it('shields the critter, wipes the enemy lock, keeps our own lock, ends turn', () => {
    const s = makeState(['SHELL_HIDE', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP']);
    s.species.ENEMY.lockedTargetCritterId = 'P-0';
    s.species.PLAYER.lockedTargetCritterId = 'E-0';
    const { nextState, eventEffect } = stepSimulation(s);
    expect(eventEffect).toEqual({ type: 'SHELL_UP', critterId: 'P-0' });
    expect(getCritter(nextState, 'P-0').status).toBe('SHIELDED');
    expect(nextState.species.ENEMY.lockedTargetCritterId).toBeNull();
    expect(nextState.species.PLAYER.lockedTargetCritterId).toBe('E-0');
    expect(nextState.turnQueue).toEqual(['E-0', 'P-0']);
    assertInvariants(nextState);
  });

  it('shield blocks the enemy peek for one enemy turn, then expires on our next wake', () => {
    let s = makeState(['SHELL_HIDE', 'PEEK_HOP'], ['PEEK_FAR', 'PEEK_FAR']);
    place(s, 'E-0', 1); // enemy cursor 1 + 5 = 6... aim at player via cursor below
    getCritter(s, 'E-0').probeCursor = 3; // 3 + 5 = 8 (player head)
    s = stepSimulation(s).nextState; // P shells
    const afterEnemy = stepSimulation(s);
    expect(afterEnemy.eventEffect).toMatchObject({ type: 'PEEK_PING', hit: false, cell: 8 });
    expect(afterEnemy.nextState.species.ENEMY.lockedTargetCritterId).toBeNull();
    expect(getCritter(afterEnemy.nextState, 'P-0').status).toBe('SHIELDED');
    // Player's next turn wakes it (shield expires), PEEK_HOP then ends the turn asleep.
    const next = stepSimulation(afterEnemy.nextState).nextState;
    expect(getCritter(next, 'P-0').status).toBe('SLEEPING');
  });
});

describe('BOOT_SLIDE (v2: the snake walks in the slot direction on a torus)', () => {
  const slideState = (direction: 'UP' | 'RIGHT' | 'DOWN' | 'LEFT', belt = 3) =>
    makeState(
      [{ type: 'BOOT_SLIDE', direction }, ...Array.from({ length: belt - 1 }, () => 'PEEK_HOP' as const)],
      ['PEEK_HOP', 'PEEK_HOP'],
    );

  it('LEFT: head steps left (wrapping inside its row), the body follows, the tail cell is vacated', () => {
    // v1 moved the ring by -1 (new body 7,8,9). v2 wraps inside row 1: head 8 steps to 15.
    const s = slideState('LEFT');
    s.species.PLAYER.lockedTargetCritterId = 'E-0';
    const { nextState, eventEffect } = stepSimulation(s);
    const p = getCritter(nextState, 'P-0');
    expect(p.bodyCells).toEqual([15, 8, 9]);
    expect(p.probeCursor).toBe(8); // unchanged
    expect(nextState.board[10]).toMatchObject({ occupantCritterId: null, isHead: false });
    expect(nextState.board[15]).toMatchObject({ occupantCritterId: 'P-0', isHead: true });
    expect(nextState.board[8]).toMatchObject({ occupantCritterId: 'P-0', isHead: false });
    expect(nextState.species.PLAYER.lockedTargetCritterId).toBe('E-0');
    expect(eventEffect).toEqual({
      type: 'SLIDE',
      critterId: 'P-0',
      moved: true,
      cells: [15, 8, 9],
      direction: 'LEFT',
      vacated: 10,
    });
    expect(nextState.turnQueue).toEqual(['E-0', 'P-0']);
    assertInvariants(nextState);
  });

  it('UP and DOWN step vertically and the body bends behind the head', () => {
    const up = stepSimulation(slideState('UP'));
    expect(getCritter(up.nextState, 'P-0').bodyCells).toEqual([0, 8, 9]);
    expect(up.eventEffect).toMatchObject({ moved: true, direction: 'UP', vacated: 10 });
    assertInvariants(up.nextState);

    const down = stepSimulation(slideState('DOWN'));
    expect(getCritter(down.nextState, 'P-0').bodyCells).toEqual([16, 8, 9]);
    assertInvariants(down.nextState);
  });

  it('wraps the column at the top edge', () => {
    const s = slideState('UP');
    place(s, 'P-0', 3); // row 0, body 3,4,5
    const { nextState } = stepSimulation(s);
    expect(getCritter(nextState, 'P-0').bodyCells).toEqual([59, 3, 4]); // 59 is row 7 of column 3
    assertInvariants(nextState);
  });

  it('RIGHT is blocked by the critter\'s own body', () => {
    const { nextState, eventEffect } = stepSimulation(slideState('RIGHT'));
    expect(getCritter(nextState, 'P-0').bodyCells).toEqual([8, 9, 10]);
    expect(eventEffect).toEqual({
      type: 'SLIDE',
      critterId: 'P-0',
      moved: false,
      cells: [8, 9, 10],
      direction: 'RIGHT',
      vacated: null,
    });
    expect(nextState.turnNumber).toBe(1);
    assertInvariants(nextState);
  });

  it('is blocked when the target tile is occupied by an enemy; ends turn, nothing moves', () => {
    const s = slideState('LEFT', 2);
    place(s, 'E-0', 14); // occupies 14,15; the head's left neighbor 15 is taken
    const { nextState, eventEffect } = stepSimulation(s);
    expect(getCritter(nextState, 'P-0').bodyCells).toEqual([8, 9]);
    expect(eventEffect).toMatchObject({ type: 'SLIDE', moved: false });
    expect(nextState.turnNumber).toBe(1);
    assertInvariants(nextState);
  });

  it('keeps the body length, even across several slides that bend and wrap', () => {
    let s = makeState(
      [
        { type: 'BOOT_SLIDE', direction: 'DOWN' },
        { type: 'BOOT_SLIDE', direction: 'LEFT' },
        { type: 'BOOT_SLIDE', direction: 'UP' },
      ],
      ['PEEK_HOP', 'PEEK_HOP'],
    );
    for (let i = 0; i < 12; i++) {
      s = stepSimulation(s).nextState; // alternates P and E turns; E only peeks
      assertInvariants(s);
      expect(getCritter(s, 'P-0').bodyCells).toHaveLength(3);
    }
  });

  it('wraps inside the row from column 0 to column 7', () => {
    const s = slideState('LEFT', 2);
    place(s, 'P-0', 0);
    const { nextState } = stepSimulation(s);
    expect(getCritter(nextState, 'P-0').bodyCells).toEqual([7, 0]);
    assertInvariants(nextState);
  });
});