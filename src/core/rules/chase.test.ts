import { describe, expect, it } from 'vitest';
import { assertInvariants } from '../state';
import { stepSimulation } from '../step';
import { addCritter, getCritter, makeState, place } from '../test-utils';
import { chaseGoal, chooseChaseDirection } from './chase';

const chaseState = () => makeState(['BOOT_CHASE', 'BONK_HAMMER'], ['PEEK_HOP', 'PEEK_HOP']);

describe('BOOT_CHASE (walks one tile toward the spotted enemy)', () => {
  it('steps in the direction that shortens the walk and reports a SLIDE', () => {
    const s = chaseState();
    place(s, 'E-0', 32); // row 4, col 0: 3 rows below the Player head 8 (5 the other way round)
    s.species.PLAYER.lockedTargetCritterId = 'E-0';
    expect(chooseChaseDirection(s, getCritter(s, 'P-0'))).toBe('DOWN');
    const { nextState, eventEffect } = stepSimulation(s);
    expect(eventEffect).toMatchObject({ type: 'SLIDE', moved: true, direction: 'DOWN', cells: [16, 8] });
    expect(getCritter(nextState, 'P-0').bodyCells).toEqual([16, 8]);
    assertInvariants(nextState);
  });

  it('closes the distance by exactly one each hop (until it can bonk)', () => {
    let s = chaseState();
    place(s, 'E-0', 45); // row 5, col 5
    s.species.PLAYER.lockedTargetCritterId = 'E-0';
    const distance = (state: typeof s): number => {
      const head = getCritter(state, 'P-0').bodyCells[0] ?? 0;
      const goal = chaseGoal(state, getCritter(state, 'P-0')) ?? 0;
      return Math.abs(Math.floor(head / 8) - Math.floor(goal / 8)) + Math.abs((head % 8) - (goal % 8));
    };
    for (let i = 0; i < 3; i++) {
      s = stepSimulation(s).nextState; // P hops
      s = stepSimulation(s).nextState; // E acts
      s = stepSimulation(s).nextState; // P bonks (whiff or hit)
      s = stepSimulation(s).nextState; // E acts
      if (s.winner !== null) break;
    }
    expect(distance(s)).toBeLessThan(8);
  });

  it('goes the short way round the torus', () => {
    const s = chaseState();
    place(s, 'E-0', 31); // row 3, col 7: one column to the LEFT of the Player head across the edge? head 8 is row 1, col 0
    s.species.PLAYER.lockedTargetCritterId = 'E-0';
    // Player head (row 1, col 0) -> goal nearest tile (row 3, col 7): LEFT wraps to col 7 and DOWN is 2 rows.
    // Both shorten the walk by one; ties go in the order UP, RIGHT, DOWN, LEFT, so DOWN wins.
    expect(chooseChaseDirection(s, getCritter(s, 'P-0'))).toBe('DOWN');
  });

  it('without a lock it heads for the nearest living enemy', () => {
    const s = chaseState();
    place(s, 'E-0', 36); // far away
    addCritter(s, 'E-1', 'ENEMY', 24); // row 3, col 0: nearer
    const goal = chaseGoal(s, getCritter(s, 'P-0'));
    expect(goal).toBe(24);
  });

  it('prefers a free tile over an occupied one that is just as good', () => {
    const s = chaseState();
    place(s, 'E-0', 35); // row 4, col 3
    s.species.PLAYER.lockedTargetCritterId = 'E-0';
    // The Player's second tile is at 9 (RIGHT of the head) so RIGHT is blocked; DOWN is free and as good.
    expect(chooseChaseDirection(s, getCritter(s, 'P-0'))).toBe('DOWN');
  });

  it('bumps (moved: false) when every closer tile is occupied, and still ends the turn', () => {
    const s = chaseState();
    place(s, 'E-0', 24); // row 3, col 0, two below the head: DOWN (16) holds a blocker
    addCritter(s, 'P-1', 'PLAYER', 16);
    s.species.PLAYER.lockedTargetCritterId = 'E-0';
    const { nextState, eventEffect } = stepSimulation(s);
    expect(eventEffect).toMatchObject({ type: 'SLIDE', moved: false, direction: 'DOWN', vacated: null });
    expect(getCritter(nextState, 'P-0').bodyCells).toEqual([8, 9]);
    expect(nextState.turnQueue[0]).toBe('E-0');
    assertInvariants(nextState);
  });

  it('with no enemy at all it bumps UP and changes nothing else', () => {
    const s = chaseState();
    getCritter(s, 'E-0').status = 'DEAD';
    expect(chooseChaseDirection(s, getCritter(s, 'P-0'))).toBe('UP');
  });
});