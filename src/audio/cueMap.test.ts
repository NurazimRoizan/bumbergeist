import { describe, expect, it } from 'vitest';
import { createInitialState, makeBelt } from '../core';
import type { SimulationState, VisualEffect } from '../core';
import { BASE_DURATION_MS, MAX_TICK_FRACTION, capDuration, planEffect } from '../scene/effects';
import { CUE_NAMES } from './catalog';
import { cuesForEffect } from './cueMap';

const freshState = (): SimulationState => {
  const result = createInitialState(
    makeBelt(['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG']),
    makeBelt(['PEEK_HOP', 'BONK_HAMMER']),
  );
  if (!result.ok) throw new Error('bad belt');
  return result.value;
};

const awake = freshState();
const asleep = ((): SimulationState => {
  const next = structuredClone(awake);
  const critter = next.critters['P-0'];
  if (!critter) throw new Error('no P-0');
  critter.status = 'SLEEPING';
  return next;
})();

const names = (effect: VisualEffect, state = awake, previous: SimulationState | null = null, tickMs = 600): string[] =>
  cuesForEffect(effect, state, previous, tickMs).map((c) => c.cue);

const peek = (over: Partial<Extract<VisualEffect, { type: 'PEEK_PING' }>> = {}): VisualEffect => ({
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

const SMASH: VisualEffect = { type: 'HAMMER_SMASH', critterId: 'P-0', targetCritterId: 'E-0', cells: [49, 50, 51] };

describe('cuesForEffect: which sound for which effect', () => {
  it('plays nothing for NONE and MATCH_END (win and lose come from the match end, not here)', () => {
    expect(names({ type: 'NONE' })).toEqual([]);
    expect(names({ type: 'MATCH_END', winner: 'PLAYER', reason: 'KNOCKOUT' })).toEqual([]);
  });

  it('Peek miss is peekMiss, Peek hit is peek', () => {
    expect(names(peek())).toEqual(['peekMiss']);
    expect(names(peek({ hit: true, targetCritterId: 'E-0' }))).toEqual(['peek']);
  });

  it('adds lock only when the actor newly spotted something', () => {
    const locked = structuredClone(awake);
    locked.species.PLAYER.lockedTargetCritterId = 'E-0';
    const hit = peek({ hit: true, targetCritterId: 'E-0' });
    expect(names(hit, locked, awake)).toEqual(['peek', 'lock']);
    expect(names(hit, locked, locked)).toEqual(['peek']); // already locked before
    expect(names(hit, awake, awake)).toEqual(['peek']); // nothing locked after
    expect(names(hit, locked, null)).toEqual(['peek', 'lock']); // first tick of a match
  });

  it('plays the lock-lost sound after the lock sound when a lock is stolen', () => {
    const previous = structuredClone(awake);
    previous.species.PLAYER.lockedTargetCritterId = 'E-0';
    const after = structuredClone(awake);
    after.species.ENEMY.lockedTargetCritterId = 'P-0';
    const stolen = peek({ critterId: 'E-0', species: 'ENEMY', hit: true, targetCritterId: 'P-0', stoleLock: true, cell: 8 });
    const cues = cuesForEffect(stolen, after, previous, 600);
    expect(cues.map((c) => c.cue)).toEqual(['peekEnemy', 'lock', 'peekMissEnemy']);
    expect(cues[2]?.delayMs).toBeGreaterThan(cues[1]?.delayMs ?? Infinity);
  });

  it('Bonk hit is bonkHit then popOut', () => {
    expect(names(SMASH)).toEqual(['bonkHit', 'popOut']);
  });

  it('Bonk too far and Bonk with nothing spotted are both bonkMiss', () => {
    expect(names({ type: 'BONK_FIZZLE', critterId: 'P-0', reason: 'OUT_OF_RANGE', targetCell: 49 })).toEqual(['bonkMiss']);
    expect(names({ type: 'BONK_FIZZLE', critterId: 'P-0', reason: 'NO_LOCK', targetCell: null })).toEqual(['bonkMiss']);
  });

  it('maps Clone, Shell and Slide', () => {
    expect(names({ type: 'EGG_HATCH', critterId: 'P-0', babyCritterId: 'P-1', cells: [12, 13, 14], direction: 'RIGHT' })).toEqual(['clone']);
    expect(names({ type: 'CLONE_CRAMPED', critterId: 'P-0' })).toEqual(['notAllowed']);
    expect(names({ type: 'SHELL_UP', critterId: 'P-0' })).toEqual(['shell']);
    expect(names({ type: 'SLIDE', critterId: 'P-0', moved: true, cells: [15, 8, 9], direction: 'LEFT', vacated: 10 })).toEqual(['slide']);
  });

  it('a blocked slide is notAllowed (the BLOCKED label)', () => {
    expect(names({ type: 'SLIDE', critterId: 'P-0', moved: false, cells: [15, 8, 9], direction: 'LEFT', vacated: null })).toEqual(['notAllowed']);
  });

  it('the enemy Peek has its own, lower sounds; the player keeps the original ones', () => {
    expect(names(peek({ species: 'ENEMY', critterId: 'E-0' }))).toEqual(['peekMissEnemy']);
    expect(names(peek({ species: 'ENEMY', critterId: 'E-0', hit: true, targetCritterId: 'P-0' }))).toEqual(['peekEnemy']);
    expect(names(peek({ species: 'PLAYER', hit: true, targetCritterId: 'E-0' }))).toEqual(['peek']);
  });

  it('a Peek blocked by a shield plays the shell clink instead of the miss sound', () => {
    expect(names(peek({ blockedByShield: true }))).toEqual(['shell']);
    expect(names(peek({ blockedByShield: true, species: 'ENEMY', critterId: 'E-0' }))).toEqual(['shell']);
  });

  it('Sleep still sounds when the Zzz label is dropped at the fastest speed', () => {
    expect(names({ type: 'SLEEP_ZZZ', critterId: 'P-0' }, asleep, null, 120)).toEqual(['sleep']);
  });

  it('a Clone without room plays one notAllowed (the shake), not two', () => {
    expect(names({ type: 'CLONE_CRAMPED', critterId: 'P-0' })).toEqual(['notAllowed']);
  });

  it('plays sleep for the Sleep effect only, not for the Zzz that follows most turns', () => {
    expect(names({ type: 'SLEEP_ZZZ', critterId: 'P-0' }, asleep)).toEqual(['sleep']);
    expect(names({ type: 'SHELL_UP', critterId: 'P-0' }, asleep)).toEqual(['shell']);
    expect(names(peek(), asleep)).toEqual(['peekMiss']);
  });

  it('only returns catalog cue names', () => {
    for (const effect of [peek(), SMASH, { type: 'CLONE_CRAMPED', critterId: 'P-0' } as VisualEffect]) {
      for (const c of cuesForEffect(effect, asleep, null, 600)) expect(CUE_NAMES).toContain(c.cue);
    }
  });
});

describe('cuesForEffect: timing follows planEffect (requirement 3.5)', () => {
  it('lands bonkHit exactly on the BONK label, after the hammer flight', () => {
    for (const tickMs of [600, 300, 120]) {
      const plan = planEffect(SMASH, awake, null, tickMs);
      const label = plan.cues.find((c) => c.kind === 'LABEL' && c.label === 'BONK');
      const bonk = cuesForEffect(SMASH, awake, null, tickMs).find((c) => c.cue === 'bonkHit');
      const labelDelay = label && 'delay' in label ? (label.delay ?? 0) : -1;
      expect(labelDelay).toBeGreaterThan(0);
      expect(bonk?.delayMs).toBe(Math.round(labelDelay));
    }
  });

  it('puts popOut after bonkHit, not before', () => {
    const cues = cuesForEffect(SMASH, awake, null, 600);
    const bonk = cues.find((c) => c.cue === 'bonkHit')?.delayMs ?? Infinity;
    const pop = cues.find((c) => c.cue === 'popOut')?.delayMs ?? -1;
    expect(pop).toBeGreaterThan(bonk);
  });
});

describe('cuesForEffect: speed scaling (requirement 3.6)', () => {
  it('uses the same hammer flight as planEffect, shorter at higher speeds', () => {
    const at = (tickMs: number): number => cuesForEffect(SMASH, awake, null, tickMs).find((c) => c.cue === 'bonkHit')?.delayMs ?? -1;
    const flight = (tickMs: number): number =>
      Math.round(Math.min(capDuration(BASE_DURATION_MS.hammer, tickMs), 0.4 * MAX_TICK_FRACTION * tickMs));
    for (const tickMs of [600, 300, 120]) expect(at(tickMs)).toBe(flight(tickMs));
    expect(at(120)).toBeLessThan(at(300));
    expect(at(300)).toBeLessThan(at(600));
  });

  it('starts every sound inside the capped tick, at every speed, for every effect', () => {
    const effects: VisualEffect[] = [
      peek(),
      peek({ hit: true, targetCritterId: 'E-0' }),
      SMASH,
      { type: 'BONK_FIZZLE', critterId: 'P-0', reason: 'OUT_OF_RANGE', targetCell: 49 },
      { type: 'SHELL_UP', critterId: 'P-0' },
      { type: 'CLONE_CRAMPED', critterId: 'P-0' },
    ];
    for (const tickMs of [600, 300, 120]) {
      for (const effect of effects) {
        for (const c of cuesForEffect(effect, asleep, null, tickMs)) {
          expect(c.delayMs, `${effect.type} ${c.cue} @${tickMs}`).toBeLessThanOrEqual(MAX_TICK_FRACTION * tickMs + 1);
        }
      }
    }
  });

  it('returns cues sorted by delay', () => {
    const cues = cuesForEffect(SMASH, asleep, null, 600);
    const delays = cues.map((c) => c.delayMs);
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
  });
});
