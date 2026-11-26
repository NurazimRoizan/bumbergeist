import { GRID_WIDTH, nearestCell, opponentOf, stepCell, toRowCol } from '../core';
import type { Direction, SimulationState, SpeciesId, VisualEffect } from '../core';

/** Every animation must finish within this share of the tick interval (Requirement 7.9). */
export const MAX_TICK_FRACTION = 0.8;

/** Floating sprites the effect player can show. */
export type OverlayLabel =
  | 'BONK'
  | 'MISS'
  | 'ZZZ'
  | 'SHELL'
  | 'LOCK_LOST'
  | 'TOO_FAR'
  | 'SPOTTED'
  | 'NO_TARGET'
  | 'BLOCKED'
  | 'NO_ROOM'
  | 'SHIELDED';

/** The Zzz label is dropped when the tick is shorter than this, so the labels that matter stay readable (A7). */
export const MIN_TICK_FOR_ZZZ_MS = 300;

/** Natural durations in ms at 1x speed; each is capped per tick by `capDuration`. */
export const BASE_DURATION_MS = {
  ring: 450,
  beam: 450,
  label: 480,
  pop: 400,
  ghost: 400,
  wobble: 360,
  shake: 360,
  bump: 300,
  slide: 380,
  hammer: 260,
} as const;

/** The tick the base durations were made for. A longer tick (1x) stretches every animation by the same factor. */
export const REFERENCE_TICK_MS = 600;

export const capDuration = (baseMs: number, tickMs: number): number =>
  Math.min(baseMs * Math.max(1, tickMs / REFERENCE_TICK_MS), MAX_TICK_FRACTION * tickMs);

/** One thing to show. Cues in a plan all start together. */
export type Cue =
  /** The Peek ring; species is the peeker (player: solid ring, enemy: dashed ring). */
  | { kind: 'RING'; cell: number; species: SpeciesId; duration: number }
  /**
   * A line from the peeker's head to the probed tile. When the straight path crosses a board edge, `wrapped` is
   * true: draw one segment from `from` to the far edge of `exitCell`, and one from the near edge of `entryCell`
   * (the opposite side, same row or column) to `to`. `direction` is the way the beam travels.
   */
  | {
      kind: 'BEAM';
      from: number;
      to: number;
      species: SpeciesId;
      wrapped: boolean;
      direction: Direction;
      exitCell: number | null;
      entryCell: number | null;
      duration: number;
    }
  /** species is set on labels caused by a Peek: the badge outline uses the peeker's side colour. */
  | { kind: 'LABEL'; label: OverlayLabel; cell: number; duration: number; delay?: number; species?: SpeciesId }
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

const DIRECTION_LIST: readonly Direction[] = ['UP', 'RIGHT', 'DOWN', 'LEFT'];

/** The direction a Peek looked in: the sticker's, or (Dizzy Peek) the one whose neighbour tile was probed. */
const beamDirection = (head: number, cell: number, direction: Direction | null): Direction | null => {
  if (direction !== null) return direction;
  return DIRECTION_LIST.find((d) => stepCell(head, d, 1) === cell) ?? null;
};

/**
 * Whether the straight line from head in direction to cell leaves the grid (crosses an edge), plus the last
 * cell inside the grid and the first one on the opposite side. Pure grid math on the flat (non-torus) board.
 */
export const planBeamPath = (
  head: number,
  cell: number,
  direction: Direction,
): { wrapped: boolean; exitCell: number | null; entryCell: number | null } => {
  const h = toRowCol(head);
  const c = toRowCol(cell);
  const last = GRID_WIDTH - 1;
  const vertical = direction === 'UP' || direction === 'DOWN';
  const sign = direction === 'DOWN' || direction === 'RIGHT' ? 1 : -1;
  const from = vertical ? h.row : h.col;
  const to = vertical ? c.row : c.col;
  // Tiles travelled forward along the direction, 1..7 (the flat line would end at from + sign * steps).
  const steps = (((to - from) * sign) % GRID_WIDTH + GRID_WIDTH) % GRID_WIDTH;
  const flatEnd = from + sign * steps;
  const wrapped = flatEnd < 0 || flatEnd > last;
  if (!wrapped) return { wrapped: false, exitCell: null, entryCell: null };
  const exitCell = stepCell(head, direction, sign === 1 ? last - from : from);
  return { wrapped: true, exitCell, entryCell: stepCell(exitCell, direction, 1) };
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
    if (tickMs < MIN_TICK_FOR_ZZZ_MS) return;
    if (head !== null && state.critters[critterId]?.status === 'SLEEPING') {
      cues.push({ kind: 'LABEL', label: 'ZZZ', cell: head, duration: d(BASE_DURATION_MS.label) });
    }
  };

  switch (effect.type) {
    case 'NONE':
    case 'MATCH_END':
      return NO_CUES;

    case 'PEEK_PING': {
      cues.push({ kind: 'RING', cell: effect.cell, species: effect.species, duration: d(BASE_DURATION_MS.ring) });
      const peekerHead = headOf(effect.critterId);
      const beamDir = peekerHead === null ? null : beamDirection(peekerHead, effect.cell, effect.direction);
      if (peekerHead !== null && beamDir !== null && peekerHead !== effect.cell) {
        const path = planBeamPath(peekerHead, effect.cell, beamDir);
        cues.push({
          kind: 'BEAM',
          from: peekerHead,
          to: effect.cell,
          species: effect.species,
          wrapped: path.wrapped,
          direction: beamDir,
          exitCell: path.exitCell,
          entryCell: path.entryCell,
          duration: d(BASE_DURATION_MS.beam),
        });
      }
      const peekLabel = (label: OverlayLabel): Cue => ({
        kind: 'LABEL',
        label,
        cell: effect.cell,
        species: effect.species,
        duration: d(BASE_DURATION_MS.label),
      });
      if (effect.hit) cues.push(peekLabel('SPOTTED'));
      else cues.push(peekLabel(effect.blockedByShield === true ? 'SHIELDED' : 'MISS'));
      if (effect.stoleLock && previous !== null) {
        // The Critter the enemy had spotted is on the actor's own side.
        const lostId = previous.species[opponentOf(effect.species)].lockedTargetCritterId;
        const lostHead = lostId === null ? null : headOf(lostId);
        if (lostHead !== null) {
          cues.push({
            kind: 'LABEL',
            label: 'LOCK_LOST',
            cell: lostHead,
            species: effect.species,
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
        cues.push({ kind: 'LABEL', label: 'NO_TARGET', cell: head, duration: d(BASE_DURATION_MS.label) });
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
      const cramped = headOf(effect.critterId);
      if (cramped !== null) cues.push({ kind: 'LABEL', label: 'NO_ROOM', cell: cramped, duration: d(BASE_DURATION_MS.label) });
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
      const slideHead = effect.cells[0];
      if (!effect.moved && slideHead !== undefined) {
        cues.push({ kind: 'LABEL', label: 'BLOCKED', cell: slideHead, duration: d(BASE_DURATION_MS.label) });
      }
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
