import { describe, expect, it } from 'vitest';
import { assertInvariants } from '../state';
import { stepSimulation } from '../step';
import { addCritter, getCritter, makeState, place } from '../test-utils';
import { findCloneWindow, MAX_CRITTERS_PER_SPECIES } from './clone';

const cloneState = () => makeState(['CLONE_EGG', 'PEEK_HOP', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP']);

describe('CLONE_EGG', () => {
  it('spawns a baby right behind the tail with the parent footprint', () => {
    const { nextState, eventEffect } = stepSimulation(cloneState());
    const baby = getCritter(nextState, 'P-1');
    expect(baby.bodyCells).toEqual([11, 12, 13]);
    expect(baby).toMatchObject({ species: 'PLAYER', pc: 0, probeCursor: 11, status: 'SLEEPING' });
    // Baby joins the line after its parent.
    expect(nextState.turnQueue).toEqual(['E-0', 'P-0', 'P-1']);
    expect(nextState.nextCritterSeq).toBe(2);
    expect(nextState.board[11]).toMatchObject({ occupantCritterId: 'P-1', isHead: true });
    expect(nextState.board[13]).toMatchObject({ occupantCritterId: 'P-1', isHead: false });
    expect(eventEffect).toEqual({
      type: 'EGG_HATCH',
      critterId: 'P-0',
      babyCritterId: 'P-1',
      cells: [11, 12, 13],
      direction: 'RIGHT', // v2: the effect reports the slot's direction
    });
    expect(nextState.turnNumber).toBe(1);
    assertInvariants(nextState);
  });

  it('prefixes enemy clones with E- and gives unique ids', () => {
    let s = makeState(['PEEK_HOP', 'PEEK_HOP'], ['CLONE_EGG', 'PEEK_HOP']);
    s = stepSimulation(s).nextState; // P
    s = stepSimulation(s).nextState; // E clones
    expect(s.critters['E-1']?.bodyCells).toEqual([43, 44]);
    expect(s.nextCritterSeq).toBe(2);
  });

  it('skips past blocked cells to the first fully empty window', () => {
    const s = cloneState();
    place(s, 'E-0', 11); // blocks 11,12
    const { nextState } = stepSimulation(s);
    expect(getCritter(nextState, 'P-1').bodyCells).toEqual([13, 14, 15]);
    assertInvariants(nextState);
  });

  it('continues the scan at the start of the board when the tail is on the last cell', () => {
    const s = cloneState();
    place(s, 'P-0', 61); // 61,62,63
    const { nextState } = stepSimulation(s);
    expect(getCritter(nextState, 'P-1').bodyCells).toEqual([0, 1, 2]);
    assertInvariants(nextState);
  });

  it('cramped: no space leaves the board unchanged and still ends the turn', () => {
    const s = cloneState();
    for (let i = 11; i <= 26; i++) s.board[i]!.occupantCritterId = 'BLOCK'; // all 16 candidate starts blocked
    const { nextState, eventEffect } = stepSimulation(s);
    expect(eventEffect).toEqual({ type: 'CLONE_CRAMPED', critterId: 'P-0' });
    expect(nextState.turnQueue).toEqual(['E-0', 'P-0']);
    expect(nextState.nextCritterSeq).toBe(1);
    expect(nextState.turnNumber).toBe(1);
  });
});

describe('CLONE_EGG directions (v2)', () => {
  const withDirection = (direction: 'UP' | 'RIGHT' | 'DOWN' | 'LEFT') =>
    makeState([{ type: 'CLONE_EGG', direction }, 'PEEK_HOP', 'PEEK_HOP'], ['PEEK_HOP', 'PEEK_HOP']);

  it('DOWN: the baby is a vertical line that starts in the scan order after the tail', () => {
    // Player body 8,9,10 (tail 10, column 2, row 1). Column-major scan: next start is row 2 of column 2 = 18.
    const { nextState, eventEffect } = stepSimulation(withDirection('DOWN'));
    expect(getCritter(nextState, 'P-1').bodyCells).toEqual([18, 26, 34]);
    expect(eventEffect).toMatchObject({ type: 'EGG_HATCH', cells: [18, 26, 34], direction: 'DOWN' });
    assertInvariants(nextState);
  });

  it('LEFT: skips candidates that overlap the parent, then lays the baby going left', () => {
    // Starts 9 and 8 are the parent's own cells; 7 is free, so the baby is 7,6,5 with its head at 7.
    const { nextState } = stepSimulation(withDirection('LEFT'));
    expect(getCritter(nextState, 'P-1').bodyCells).toEqual([7, 6, 5]);
    assertInvariants(nextState);
  });

  it('UP: skips windows blocked by the enemy and finds a later start', () => {
    // Column-major scan upward from tail 10: starts 2, 57, 49 (enemy head), then 41.
    // Start 2 would run up into 58 and 50 (50 is the enemy's body), 57 into 49 (enemy), 49 itself is taken.
    const s = withDirection('UP');
    place(s, 'E-0', 49); // the enemy sits in the way (default enemy cells moved in v2.1)
    const { nextState } = stepSimulation(s);
    expect(getCritter(nextState, 'P-1').bodyCells).toEqual([41, 33, 25]);
    assertInvariants(nextState);
  });

  it('a window that crosses a board edge wraps inside its row and is still a valid body', () => {
    // v1 continued onto the next row (6,7,8); v2 wraps inside the row (6,7,0).
    const s = withDirection('RIGHT');
    place(s, 'P-0', 3); // body 3,4,5, tail 5, so the first start is 6
    const { nextState } = stepSimulation(s);
    expect(getCritter(nextState, 'P-1').bodyCells).toEqual([6, 7, 0]);
    assertInvariants(nextState);
  });

  it('cramped when every candidate window is blocked, whatever the direction', () => {
    for (const direction of ['UP', 'DOWN', 'LEFT', 'RIGHT'] as const) {
      const s = withDirection(direction);
      for (let i = 0; i < 64; i++) {
        if (s.board[i]!.occupantCritterId === null) s.board[i]!.occupantCritterId = 'BLOCK';
      }
      expect(stepSimulation(s).eventEffect).toEqual({ type: 'CLONE_CRAMPED', critterId: 'P-0' });
    }
  });
});

describe('population cap', () => {
  it('allows a clone up to the cap and blocks it at the cap', () => {
    const below = cloneState();
    for (let i = 0; i < MAX_CRITTERS_PER_SPECIES - 2; i++) addCritter(below, `P-${i + 10}`, 'PLAYER', 30 + i * 4);
    // 1 original + (cap - 2) extras = cap - 1 living: one more clone is allowed
    expect(stepSimulation(below).eventEffect.type).toBe('EGG_HATCH');

    const atCap = cloneState();
    for (let i = 0; i < MAX_CRITTERS_PER_SPECIES - 1; i++) addCritter(atCap, `P-${i + 10}`, 'PLAYER', 30 + i * 4);
    const { eventEffect, nextState } = stepSimulation(atCap);
    expect(eventEffect).toEqual({ type: 'CLONE_CRAMPED', critterId: 'P-0' });
    expect(nextState.nextCritterSeq).toBe(1);
  });

  it('dead critters do not count toward the cap, and the cap is per species', () => {
    const s = cloneState();
    for (let i = 0; i < MAX_CRITTERS_PER_SPECIES - 1; i++) addCritter(s, `P-${i + 10}`, 'PLAYER', 30 + i * 4);
    // Kill one of the extras
    const victim = getCritter(s, 'P-10');
    victim.status = 'DEAD';
    s.turnQueue = s.turnQueue.filter((id) => id !== 'P-10');
    for (const c of victim.bodyCells) {
      s.board[c]!.occupantCritterId = null;
      s.board[c]!.occupantSpecies = null;
      s.board[c]!.isHead = false;
    }
    expect(stepSimulation(s).eventEffect.type).toBe('EGG_HATCH');
  });
});

describe('findCloneWindow', () => {
  it('accepts a window whose start is the 16th candidate (k = 15)', () => {
    const s = cloneState();
    for (let i = 11; i <= 25; i++) s.board[i]!.occupantCritterId = 'BLOCK';
    expect(findCloneWindow(s.board, 10, 3, 'RIGHT')).toEqual([26, 27, 28]);
  });

  it('rejects when all 16 candidate starts are blocked', () => {
    const s = cloneState();
    for (let i = 11; i <= 26; i++) s.board[i]!.occupantCritterId = 'BLOCK';
    expect(findCloneWindow(s.board, 10, 3, 'RIGHT')).toBeNull();
  });

  it('does not overlap the parent body', () => {
    const s = cloneState();
    expect(findCloneWindow(s.board, 10, 3, 'RIGHT')).toEqual([11, 12, 13]);
  });
});
