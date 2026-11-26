import { describe, expect, it } from 'vitest';
import { createInitialState, makeBelt } from '../core';
import type { SimulationState, VisualEffect } from '../core';
import type { Direction } from '../core';
import type { Cue } from './effects';
import { capDuration, MAX_TICK_FRACTION, MIN_TICK_FOR_ZZZ_MS, planBeamPath, planEffect } from './effects';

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
    // A longer tick (1x is 900 ms) stretches the animation in proportion, still inside 80% of the tick.
    expect(capDuration(450, 900)).toBe(675);
    expect(capDuration(480, 900)).toBe(720);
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
      // At the fastest speed the Zzz label is dropped, so the Sleep effect then has nothing to show.
      if (!(effect.type === 'SLEEP_ZZZ' && tickMs < MIN_TICK_FOR_ZZZ_MS)) expect(plan.cues.length).toBeGreaterThan(0);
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

type PeekEffect = Extract<VisualEffect, { type: 'PEEK_PING' }>;
const peekEffect = (over: Partial<PeekEffect>): PeekEffect => ({
  type: 'PEEK_PING',
  critterId: 'P-0',
  species: 'PLAYER',
  cell: 10,
  hit: false,
  targetCritterId: null,
  direction: 'RIGHT',
  stoleLock: false,
  comboStep: 0,
  ...over,
});
/** The labels of a plan, without the Zzz that follows a turn of a sleeping actor. */
const labelsOf = (cues: readonly Cue[]): string[] =>
  cues.flatMap((c) => (c.kind === 'LABEL' && c.label !== 'ZZZ' ? [c.label] : []));
const beamOf = (cues: readonly Cue[]): Extract<Cue, { kind: 'BEAM' }> | undefined =>
  cues.find((c): c is Extract<Cue, { kind: 'BEAM' }> => c.kind === 'BEAM');

describe('planEffect: outcome cues (A)', () => {
  const awake = freshState(); // P-0 head 8 (row 1, col 0)

  it('a Peek hit adds SPOTTED on the probed tile, a plain miss keeps MISS', () => {
    const hit = planEffect(peekEffect({ hit: true, targetCritterId: 'E-0' }), awake, null, 600).cues;
    expect(hit.find((c) => c.kind === 'LABEL' && c.label === 'SPOTTED')).toMatchObject({ cell: 10, species: 'PLAYER' });
    expect(labelsOf(hit)).not.toContain('MISS');
    const miss = planEffect(peekEffect({}), awake, null, 600).cues;
    expect(labelsOf(miss)).toEqual(['MISS']);
  });

  it('a Peek blocked by a shield shows SHIELDED on the target instead of MISS', () => {
    const cues = planEffect(peekEffect({ blockedByShield: true }), awake, null, 600).cues;
    expect(labelsOf(cues)).toEqual(['SHIELDED']);
    expect(cues.find((c) => c.kind === 'LABEL')).toMatchObject({ cell: 10, species: 'PLAYER' });
    expect(labelsOf(planEffect(peekEffect({ blockedByShield: false }), awake, null, 600).cues)).toEqual(['MISS']);
  });

  it('puts the peeker on the ring, on the beam and on every peek label (B1-B3)', () => {
    const cues = planEffect(peekEffect({ species: 'ENEMY', critterId: 'E-0', cell: 53, direction: 'LEFT', blockedByShield: true }), awake, null, 600).cues;
    expect(cues.find((c) => c.kind === 'RING')).toMatchObject({ species: 'ENEMY', cell: 53 });
    expect(beamOf(cues)).toMatchObject({ species: 'ENEMY', from: awake.critters['E-0']?.bodyCells[0], to: 53 });
    expect(cues.find((c) => c.kind === 'LABEL' && c.label === 'SHIELDED')).toMatchObject({ species: 'ENEMY' });
  });

  it('puts the lock-lost label on the peeker side colour too', () => {
    const previous = structuredClone(awake);
    previous.species.PLAYER.lockedTargetCritterId = 'E-0';
    const cues = planEffect(
      peekEffect({ species: 'ENEMY', critterId: 'E-0', hit: true, targetCritterId: 'P-0', cell: 8, stoleLock: true, direction: 'DOWN' }),
      awake,
      previous,
      600,
    ).cues;
    expect(cues.find((c) => c.kind === 'LABEL' && c.label === 'LOCK_LOST')).toMatchObject({ species: 'ENEMY' });
  });

  it('Bonk with nothing spotted shows NO_TARGET over the attacker and keeps the wobble', () => {
    const cues = planEffect({ type: 'BONK_FIZZLE', critterId: 'P-0', reason: 'NO_LOCK', targetCell: null }, awake, null, 600).cues;
    expect(cues.find((c) => c.kind === 'LABEL' && c.label === 'NO_TARGET')).toMatchObject({ cell: 8 });
    expect(cues.some((c) => c.kind === 'WOBBLE')).toBe(true);
    const tooFar = planEffect({ type: 'BONK_FIZZLE', critterId: 'P-0', reason: 'OUT_OF_RANGE', targetCell: 49 }, awake, null, 600).cues;
    expect(labelsOf(tooFar)).toEqual(['TOO_FAR']);
  });

  it('a blocked slide shows BLOCKED over the head and keeps the bump; a slide that moved does not', () => {
    const blocked = planEffect({ type: 'SLIDE', critterId: 'P-0', moved: false, cells: [10, 9, 8], direction: 'RIGHT', vacated: null }, awake, null, 600).cues;
    expect(blocked.find((c) => c.kind === 'LABEL' && c.label === 'BLOCKED')).toMatchObject({ cell: 10 });
    expect(blocked.find((c) => c.kind === 'SLIDE')).toMatchObject({ moved: false });
    const moved = planEffect({ type: 'SLIDE', critterId: 'P-0', moved: true, cells: [15, 8, 9], direction: 'LEFT', vacated: 10 }, awake, null, 600).cues;
    expect(labelsOf(moved)).not.toContain('BLOCKED');
  });

  it('a cramped Clone shows NO_ROOM and keeps the shake', () => {
    const cues = planEffect({ type: 'CLONE_CRAMPED', critterId: 'P-0' }, awake, null, 600).cues;
    expect(cues.find((c) => c.kind === 'LABEL' && c.label === 'NO_ROOM')).toMatchObject({ cell: 8 });
    expect(cues.some((c) => c.kind === 'SHAKE')).toBe(true);
  });

  it('drops the Zzz label below 300 ms per tick and keeps it from 300 ms', () => {
    const asleep = withActorAsleep(awake, 'P-0');
    const effect: VisualEffect = { type: 'BONK_FIZZLE', critterId: 'P-0', reason: 'NO_LOCK', targetCell: null };
    const zzz = (tickMs: number): boolean =>
      planEffect(effect, asleep, null, tickMs).cues.some((c) => c.kind === 'LABEL' && c.label === 'ZZZ');
    expect(zzz(120)).toBe(false);
    expect(zzz(299)).toBe(false);
    expect(zzz(300)).toBe(true);
    expect(labelsOf(planEffect(effect, asleep, null, 120).cues)).toEqual(['NO_TARGET']);
  });

  it.each([600, 300, 120])('keeps every new cue inside the capped tick at %i ms', (tickMs) => {
    const asleep = withActorAsleep(awake, 'P-0');
    const effects: VisualEffect[] = [
      peekEffect({ hit: true, targetCritterId: 'E-0' }),
      peekEffect({ blockedByShield: true }),
      peekEffect({ cell: 14, direction: 'RIGHT' }),
      peekEffect({ direction: null, cell: 15 }),
      { type: 'BONK_FIZZLE', critterId: 'P-0', reason: 'NO_LOCK', targetCell: null },
      { type: 'SLIDE', critterId: 'P-0', moved: false, cells: [10, 9, 8], direction: 'RIGHT', vacated: null },
      { type: 'CLONE_CRAMPED', critterId: 'P-0' },
    ];
    for (const effect of effects) {
      for (const cue of planEffect(effect, asleep, null, tickMs).cues) {
        const delay = 'delay' in cue ? (cue.delay ?? 0) : 0;
        expect(delay + cue.duration, `${effect.type} ${cue.kind}`).toBeLessThanOrEqual(MAX_TICK_FRACTION * tickMs + 1e-9);
      }
    }
  });
});

describe('planBeamPath and the BEAM cue (C1)', () => {
  const at = (row: number, col: number): number => row * 8 + col;

  it('is not wrapped when the straight line stays on the board', () => {
    expect(planBeamPath(at(3, 1), at(3, 3), 'RIGHT')).toEqual({ wrapped: false, exitCell: null, entryCell: null });
    expect(planBeamPath(at(3, 6), at(3, 1), 'LEFT')).toEqual({ wrapped: false, exitCell: null, entryCell: null });
    expect(planBeamPath(at(1, 4), at(6, 4), 'DOWN').wrapped).toBe(false); // Far Peek, 5 tiles
    expect(planBeamPath(at(6, 4), at(1, 4), 'UP').wrapped).toBe(false);
  });

  it.each<[Direction, number, number, number, number]>([
    // direction, head, probed tile, last tile inside the board, first tile on the opposite side
    ['RIGHT', at(2, 6), at(2, 0), at(2, 7), at(2, 0)], // Hop: 6 -> 7 -> off -> 0
    ['RIGHT', at(2, 7), at(2, 1), at(2, 7), at(2, 0)], // head on the edge already
    ['LEFT', at(5, 1), at(5, 7), at(5, 0), at(5, 7)],
    ['LEFT', at(5, 0), at(5, 6), at(5, 0), at(5, 7)],
    ['DOWN', at(6, 3), at(0, 3), at(7, 3), at(0, 3)],
    ['DOWN', at(4, 3), at(1, 3), at(7, 3), at(0, 3)], // Far Peek: 4 + 5 = 9 -> row 1
    ['UP', at(1, 2), at(7, 2), at(0, 2), at(7, 2)],
    ['UP', at(3, 2), at(6, 2), at(0, 2), at(7, 2)], // Far Peek: 3 - 5 = -2 -> row 6
  ])('wraps %s from %i to %i through the edge', (direction, head, cell, exitCell, entryCell) => {
    expect(planBeamPath(head, cell, direction)).toEqual({ wrapped: true, exitCell, entryCell });
  });

  it('wrapped is false for no cell of a Hop or Far Peek that stays inside, in all four directions', () => {
    const delta: Record<Direction, [number, number]> = { UP: [-1, 0], DOWN: [1, 0], LEFT: [0, -1], RIGHT: [0, 1] };
    for (const direction of ['UP', 'RIGHT', 'DOWN', 'LEFT'] as const) {
      for (const distance of [2, 5]) {
        for (let head = 0; head < 64; head += 1) {
          const row = Math.floor(head / 8) + (delta[direction][0] ?? 0) * distance;
          const col = (head % 8) + (delta[direction][1] ?? 0) * distance;
          const inside = row >= 0 && row < 8 && col >= 0 && col < 8;
          const cell = ((((row % 8) + 8) % 8) * 8) + (((col % 8) + 8) % 8);
          expect(planBeamPath(head, cell, direction).wrapped, `${direction} ${distance} from ${head}`).toBe(!inside);
        }
      }
    }
  });

  it('plans one BEAM from the head to the probed tile for a Hop that stays inside', () => {
    const state = freshState();
    const beam = beamOf(planEffect(peekEffect({ cell: 10 }), state, null, 600).cues);
    expect(beam).toMatchObject({ from: 8, to: 10, wrapped: false, exitCell: null, entryCell: null, direction: 'RIGHT', species: 'PLAYER' });
  });

  it('plans a wrapped BEAM with the edge cells when the Hop crosses the edge', () => {
    const state = structuredClone(freshState());
    const head = state.critters['P-0'];
    if (!head) throw new Error('no P-0');
    head.bodyCells = [at(1, 6), at(1, 5), at(1, 4)];
    const beam = beamOf(planEffect(peekEffect({ cell: at(1, 0), direction: 'RIGHT' }), state, null, 600).cues);
    expect(beam).toMatchObject({ from: at(1, 6), to: at(1, 0), wrapped: true, exitCell: at(1, 7), entryCell: at(1, 0), direction: 'RIGHT' });
  });

  it('Dizzy Peek (no direction) gets a short beam to the neighbour tile, wrapped only across an edge', () => {
    const state = freshState();
    const inside = beamOf(planEffect(peekEffect({ direction: null, cell: 9 }), state, null, 600).cues);
    expect(inside).toMatchObject({ from: 8, to: 9, wrapped: false, direction: 'RIGHT' });
    const across = beamOf(planEffect(peekEffect({ direction: null, cell: 15 }), state, null, 600).cues); // left of col 0
    expect(across).toMatchObject({ from: 8, to: 15, wrapped: true, direction: 'LEFT', exitCell: 8, entryCell: 15 });
  });
});