import { nearestCell, opponentOf } from '../core';
import type { Direction, SimulationState, SpeciesId, VisualEffect } from '../core';

/** Every animation must finish within this share of the tick interval (Requirement 7.9). */
export const MAX_TICK_FRACTION = 0.8;

/** Floating sprites the effect player can show. */
export type OverlayLabel = 'BONK' | 'MISS' | 'ZZZ' | 'SHELL' | 'LOCK_LOST' | 'TOO_FAR';

/** Natural durations in ms at 1x speed; each is capped per tick by `capDuration`. */
export const BASE_DURATION_MS = {
  ring: 450,
  label: 480,
  pop: 400,
  ghost: 400,
  wobble: 360,
  shake: 360,
  bump: 300,
  slide: 380,
  hammer: 260,
} as const;

export const capDuration = (baseMs: number, tickMs: number): number =>
  Math.min(baseMs, MAX_TICK_FRACTION * tickMs);

/** One thing to show. Cues in a plan all start together. */
export type Cue =
  | { kind: 'RING'; cell: number; duration: number }
  | { kind: 'LABEL'; label: OverlayLabel; cell: number; duration: number; delay?: number }
  /** The hammer sails from the attacker's head to the target; a miss falls short and drops. */
  | { kind: 'HAMMER_FLY'; from: number; to: number; hit: boolean; duration: number }
  | { kind: 'POP_IN'; cells: readonly number[]; duration: number }
  | { kind: 'POP_OUT'; cells: readonly number[]; species: SpeciesId; duration: number; delay?: number }
  | { kind: 'WOBBLE'; cell: number; duration: number }
  | { kind: 'SHAKE'; cells: readonly number[]; duration: number }
  | { kind: 'BUMP'; cell: number; duration: number }
  | {
      kind: 'SLIDE';
      /** The body after the move, head first. */
      cells: readonly number[];
      moved: boolean;
      direction: Direction;
      /** The cell the tail left, or null when the slide was blocked. */
      vacated: number | null;
      duration: number;
    };

export interface EffectPlan {
  readonly cues: readonly Cue[];
}

const NO_CUES: EffectPlan = { cues: [] };

/**
 * Turns the effect of a tick into animation cues. Pure data: no three.js or
 * animejs here, so it is easy to test.
 *
 * `state` is the state AFTER the tick (the board has already changed);
 * `previous` is the state after the prior tick, or null at the start of a match.
 * Effects are cosmetic overlays on top of the already-updated board.
 */
export const planEffect = (
  effect: VisualEffect,
  state: SimulationState,
  previous: SimulationState | null,
  tickMs: number,
): EffectPlan => {
  const d = (base: number): number => capDuration(base, tickMs);
  /** The hammer's flight takes at most 40% of the capped tick, so the smash after it always fits. */
  const flight = Math.min(d(BASE_DURATION_MS.hammer), 0.4 * MAX_TICK_FRACTION * tickMs);
  /** A duration that starts after delay ms and still ends inside the capped tick. */
  const after = (base: number, delay: number): number =>
    Math.max(1, Math.min(base, MAX_TICK_FRACTION * tickMs - delay));
  const cues: Cue[] = [];

  const headOf = (critterId: string): number | null => {
    const critter = state.critters[critterId];
    return critter ? (critter.bodyCells[0] ?? null) : null;
  };

  /** `Zzz` over the actor when its turn ended (it is asleep after the tick). */
  const addSleepCue = (critterId: string): void => {
    const head = headOf(critterId);
    if (head !== null && state.critters[critterId]?.status === 'SLEEPING') {
      cues.push({ kind: 'LABEL', label: 'ZZZ', cell: head, duration: d(BASE_DURATION_MS.label) });
    }
  };

  switch (effect.type) {
    case 'NONE':
    case 'MATCH_END':
      return NO_CUES;

    case 'PEEK_PING': {
      cues.push({ kind: 'RING', cell: effect.cell, duration: d(BASE_DURATION_MS.ring) });
      if (!effect.hit) {
        cues.push({ kind: 'LABEL', label: 'MISS', cell: effect.cell, duration: d(BASE_DURATION_MS.label) });
      }
      if (effect.stoleLock && previous !== null) {
        // The Critter the enemy had spotted is on the actor's own side.
        const lostId = previous.species[opponentOf(effect.species)].lockedTargetCritterId;
        const lostHead = lostId === null ? null : headOf(lostId);
        if (lostHead !== null) {
          cues.push({
            kind: 'LABEL',
            label: 'LOCK_LOST',
            cell: lostHead,
            duration: d(BASE_DURATION_MS.label),
          });
        }
      }
      addSleepCue(effect.critterId);
      break;
    }

    case 'HAMMER_SMASH': {
      // The hammer flies first; the smash lands when it arrives. Everything fits in the capped tick.
      const head = headOf(effect.critterId);
      const landing = head === null ? null : nearestCell(head, effect.cells);
      const fly = landing === null ? 0 : flight;
      if (head !== null && landing !== null) {
        cues.push({ kind: 'HAMMER_FLY', from: head, to: landing, hit: true, duration: fly });
      }
      const first = effect.cells[0];
      if (first !== undefined) {
        cues.push({ kind: 'LABEL', label: 'BONK', cell: first, delay: fly, duration: after(BASE_DURATION_MS.label, fly) });
      }
      const species = state.critters[effect.targetCritterId]?.species;
      if (species !== undefined) {
        cues.push({ kind: 'POP_OUT', cells: effect.cells, species, delay: fly, duration: after(BASE_DURATION_MS.ghost, fly) });
      }
      addSleepCue(effect.critterId);
      break;
    }

    case 'BONK_FIZZLE': {
      const head = headOf(effect.critterId);
      if (effect.reason === 'OUT_OF_RANGE' && head !== null && effect.targetCell !== null) {
        // Too far: the hammer falls short, then a TOO FAR tag shows over the attacker.
        const fly = flight;
        cues.push({ kind: 'HAMMER_FLY', from: head, to: effect.targetCell, hit: false, duration: fly });
        cues.push({ kind: 'LABEL', label: 'TOO_FAR', cell: head, delay: fly, duration: after(BASE_DURATION_MS.label, fly) });
      } else if (head !== null) {
        cues.push({ kind: 'WOBBLE', cell: head, duration: d(BASE_DURATION_MS.wobble) });
      }
      addSleepCue(effect.critterId);
      break;
    }

    case 'EGG_HATCH': {
      cues.push({ kind: 'POP_IN', cells: effect.cells, duration: d(BASE_DURATION_MS.pop) });
      addSleepCue(effect.critterId);
      break;
    }

    case 'CLONE_CRAMPED': {
      const cells = state.critters[effect.critterId]?.bodyCells ?? [];
      cues.push({ kind: 'SHAKE', cells, duration: d(BASE_DURATION_MS.shake) });
      addSleepCue(effect.critterId);
      break;
    }

    case 'SHELL_UP': {
      const head = headOf(effect.critterId);
      if (head !== null) {
        cues.push({ kind: 'BUMP', cell: head, duration: d(BASE_DURATION_MS.bump) });
        cues.push({ kind: 'LABEL', label: 'SHELL', cell: head, duration: d(BASE_DURATION_MS.label) });
      }
      break;
    }

    case 'SLIDE': {
      cues.push({
        kind: 'SLIDE',
        cells: effect.cells,
        moved: effect.moved,
        direction: effect.direction,
        vacated: effect.vacated,
        duration: d(BASE_DURATION_MS.slide),
      });
      addSleepCue(effect.critterId);
      break;
    }

    case 'SLEEP_ZZZ': {
      addSleepCue(effect.critterId);
      break;
    }
  }

  return { cues };
};
