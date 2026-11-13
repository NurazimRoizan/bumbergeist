import { describe, expect, it } from 'vitest';
import { createInitialState, makeBelt } from '../core';
import type { SimulationState, VisualEffect } from '../core';
import { capDuration, MAX_TICK_FRACTION, planEffect } from './effects';

const freshState = (): SimulationState => {
  const result = createInitialState(
    makeBelt(['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG']),
    makeBelt(['PEEK_HOP', 'BONK_HAMMER']),
  );
  if (!result.ok) throw new Error('bad belt');
  return result.value;
};

const withActorAsleep = (state: SimulationState, id: string): SimulationState => {
  const next = structuredClone(state);
  const critter = next.critters[id];
  if (!critter) throw new Error(`no critter ${id}`);
  critter.status = 'SLEEPING';
  return next;
};

const EFFECTS: VisualEffect[] = [
  { type: 'PEEK_PING', critterId: 'P-0', species: 'PLAYER', cell: 10, hit: false, targetCritterId: null, direction: 'RIGHT', stoleLock: false, comboStep: 0 },
  { type: 'HAMMER_SMASH', critterId: 'P-0', targetCritterId: 'E-0', cells: [49, 50, 51] },
  { type: 'BONK_FIZZLE', critterId: 'P-0', reason: 'NO_LOCK', targetCell: null },
  { type: 'BONK_FIZZLE', critterId: 'P-0', reason: 'OUT_OF_RANGE', targetCell: 49 },
  { type: 'EGG_HATCH', critterId: 'P-0', babyCritterId: 'P-1', cells: [12, 13, 14], direction: 'RIGHT' },
  { type: 'CLONE_CRAMPED', critterId: 'P-0' },
  { type: 'SHELL_UP', critterId: 'P-0' },
  { type: 'SLIDE', critterId: 'P-0', moved: true, cells: [15, 8, 9], direction: 'LEFT', vacated: 10 },
  { type: 'SLEEP_ZZZ', critterId: 'P-0' },
];

describe('capDuration', () => {
  it('never exceeds 80% of the tick', () => {
    expect(capDuration(450, 600)).toBe(450);
    expect(capDuration(450, 300)).toBe(240);
    expect(capDuration(450, 120)).toBeCloseTo(96);
  });
});

describe('planEffect', () => {
  const state = withActorAsleep(freshState(), 'P-0');

  it('plays nothing for NONE and MATCH_END', () => {
    expect(planEffect({ type: 'NONE' }, state, null, 600).cues).toEqual([]);
    expect(
      planEffect({ type: 'MATCH_END', winner: 'DRAW', reason: 'TIME_LIMIT' }, state, null, 600).cues,
    ).toEqual([]);
  });

  it.each([600, 300, 120])('caps every cue to 80%% of a %i ms tick, and scales with speed', (tickMs) => {
    for (const effect of EFFECTS) {
      const plan = planEffect(effect, state, null, tickMs);
      expect(plan.cues.length).toBeGreaterThan(0);
      for (const cue of plan.cues) {
        expect(cue.duration).toBeGreaterThan(0);
        // A delayed cue (the smash after the hammer lands) must still end inside the capped tick.
        const delay = 'delay' in cue ? (cue.delay ?? 0) : 0;
        expect(delay + cue.duration).toBeLessThanOrEqual(MAX_TICK_FRACTION * tickMs + 1e-9);
      }
    }
  });

  it('adds a ring plus a ? on a Peek miss, and only the ring on a hit', () => {
    const miss = planEffect(EFFECTS[0] as VisualEffect, state, null, 600).cues;
    expect(miss.some((c) => c.kind === 'RING' && c.cell === 10)).toBe(true);
    expect(miss.some((c) => c.kind === 'LABEL' && c.label === 'MISS')).toBe(true);

    const hit = planEffect(
      { type: 'PEEK_PING', critterId: 'P-0', species: 'PLAYER', cell: 49, hit: true, targetCritterId: 'E-0', direction: null, stoleLock: false, comboStep: 1 },
      state,
      null,
      600,
    ).cues;
    expect(hit.some((c) => c.kind === 'LABEL' && c.label === 'MISS')).toBe(false);
  });

  it('flashes the lock-lost cue on the previously locked Critter when a lock is stolen', () => {
    const previous = structuredClone(state);
    previous.species.PLAYER.lockedTargetCritterId = 'E-0'; // the Player had spotted E-0
    const stolen = planEffect(
      { type: 'PEEK_PING', critterId: 'E-0', species: 'ENEMY', cell: 8, hit: true, targetCritterId: 'P-0', direction: 'DOWN', stoleLock: true, comboStep: 1 },
      state,
      previous,
      600,
    ).cues;
    const head = state.critters['E-0']?.bodyCells[0];
    expect(stolen.some((c) => c.kind === 'LABEL' && c.label === 'LOCK_LOST' && c.cell === head)).toBe(true);
  });

  it('shows BONK! plus a pop-out of every smashed cell, after the hammer has flown to the nearest one', () => {
    const cues = planEffect(EFFECTS[1] as VisualEffect, state, null, 600).cues;
    const fly = cues.find((c) => c.kind === 'HAMMER_FLY');
    // Player head is 8; of the smashed cells 49, 50, 51 the nearest is 49.
    expect(fly).toMatchObject({ kind: 'HAMMER_FLY', from: 8, to: 49, hit: true });
    const bonk = cues.find((c) => c.kind === 'LABEL' && c.label === 'BONK');
    expect(bonk).toMatchObject({ cell: 49 });
    expect(bonk && 'delay' in bonk ? bonk.delay : 0).toBe(fly?.duration);
    expect(cues.some((c) => c.kind === 'POP_OUT' && c.cells.length === 3 && c.species === 'ENEMY')).toBe(true);
  });

  it('an out-of-range Bonk throws the hammer short and tags TOO FAR over the attacker (no wobble)', () => {
    const cues = planEffect(
      { type: 'BONK_FIZZLE', critterId: 'P-0', reason: 'OUT_OF_RANGE', targetCell: 49 },
      state,
      null,
      600,
    ).cues;
    expect(cues.find((c) => c.kind === 'HAMMER_FLY')).toMatchObject({ from: 8, to: 49, hit: false });
    expect(cues.find((c) => c.kind === 'LABEL' && c.label === 'TOO_FAR')).toMatchObject({ cell: 8 });
    expect(cues.some((c) => c.kind === 'WOBBLE')).toBe(false);
  });

  it('shows Zzz over an actor that ended its turn asleep, but not over a shielded one', () => {
    const asleep = planEffect({ type: 'BONK_FIZZLE', critterId: 'P-0', reason: 'NO_LOCK', targetCell: null }, state, null, 600).cues;
    expect(asleep.some((c) => c.kind === 'LABEL' && c.label === 'ZZZ')).toBe(true);

    const shielded = structuredClone(state);
    const critter = shielded.critters['P-0'];
    if (critter) critter.status = 'SHIELDED';
    const cues = planEffect({ type: 'SHELL_UP', critterId: 'P-0' }, shielded, null, 600).cues;
    expect(cues.some((c) => c.kind === 'LABEL' && c.label === 'ZZZ')).toBe(false);
    expect(cues.some((c) => c.kind === 'LABEL' && c.label === 'SHELL')).toBe(true);
  });

  it('passes the slide direction, the new body and the vacated cell on to the slide cue', () => {
    const effect: VisualEffect = {
      type: 'SLIDE',
      critterId: 'P-0',
      moved: true,
      cells: [16, 8, 9],
      direction: 'DOWN',
      vacated: 10,
    };
    const cue = planEffect(effect, state, null, 600).cues.find((c) => c.kind === 'SLIDE');
    expect(cue).toMatchObject({ kind: 'SLIDE', moved: true, direction: 'DOWN', vacated: 10, cells: [16, 8, 9] });
  });
});
