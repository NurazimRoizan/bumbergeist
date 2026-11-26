/**
 * Maps a published game effect to sounds (themed-audio requirements 3.2, 3.5, 3.6). Pure: no Web Audio, no
 * stores. It does not invent timings. It asks `planEffect` (the same function the effect player uses) for the
 * cues the player will SEE and puts each sound on the matching visual moment: `bonkHit` on the BONK label
 * (after the hammer's flight), `popOut` just after it, and so on. Because `planEffect` already caps every
 * duration with `capDuration(base, tickMs)`, the delays shrink with the playback speed in the same way.
 *
 * Which sound goes with which cue, in plain words:
 *  - Peek hit `peek` (plus `lock` when it spotted something, and `peekMiss` when it stole the other side's lock);
 *    Peek miss `peekMiss`; Peek blocked by a shield `shell`. The enemy's Peek uses the lower `peekEnemy` and
 *    `peekMissEnemy` instead of `peek` and `peekMiss`, so the two sides sound different.
 *  - New outcome labels: `SPOTTED` rides on the peek sound, `SHIELDED` is the `shell` clink, `NO_TARGET` and `NO_ROOM`
 *    share the sound of their wobble and shake (`bonkMiss`, `notAllowed`), `BLOCKED` is `notAllowed`.
 *  - Bonk hit `bonkHit` on the label and `popOut` just after it. Bonk too far or with nothing spotted: `bonkMiss`.
 *  - Clone hatches `clone`; Clone has no room `notAllowed`. Shell `shell`. Slide that moved `slide`, a blocked
 *    slide `notAllowed`. Asleep after the turn `sleep`.
 */
import type { SimulationState, VisualEffect } from '../core';
import { planEffect } from '../scene/effects';
import type { Cue as VisualCue } from '../scene/effects';
import type { CueName } from './catalog';

export interface ScheduledCue {
  readonly cue: CueName;
  /** Milliseconds after the tick that published the effect. */
  readonly delayMs: number;
}

/** The popOut puff follows the knock by this much, before the speed cap. */
const POP_AFTER_KNOCK_MS = 80;
/** Where inside the ring's time the lock sound lands, as a share of the ring duration. */
const LOCK_AT = 0.35;
/** The lock-lost sound follows the lock sound by this share of the ring duration. */
const LOST_AFTER_LOCK = 0.3;

const ms = (value: number): number => Math.round(value);

/**
 * `state` is the state after the tick, `previous` the state after the tick before (null at the start of a
 * match), `tickMs` the current tick interval: the same arguments `planEffect` takes. Result is sorted by delay.
 */
export const cuesForEffect = (
  effect: VisualEffect,
  state: SimulationState,
  previous: SimulationState | null,
  tickMs: number,
): readonly ScheduledCue[] => {
  const plan = planEffect(effect, state, previous, tickMs);
  const out: ScheduledCue[] = [];
  const add = (cue: CueName, delayMs: number): void => {
    out.push({ cue, delayMs: Math.max(0, ms(delayMs)) });
  };
  const delayOf = (visual: VisualCue): number => ('delay' in visual ? (visual.delay ?? 0) : 0);

  const lockLost = plan.cues.some((c) => c.kind === 'LABEL' && c.label === 'LOCK_LOST');

  for (const visual of plan.cues) {
    switch (visual.kind) {
      case 'RING': {
        if (effect.type !== 'PEEK_PING') break;
        const enemy = effect.species === 'ENEMY';
        const hitCue: CueName = enemy ? 'peekEnemy' : 'peek';
        const missCue: CueName = enemy ? 'peekMissEnemy' : 'peekMiss';
        if (!effect.hit) {
          add(effect.blockedByShield === true ? 'shell' : missCue, 0);
          break;
        }
        add(hitCue, 0);
        const before = previous?.species[effect.species].lockedTargetCritterId ?? null;
        const after = state.species[effect.species].lockedTargetCritterId;
        const lockAt = visual.duration * LOCK_AT;
        if (after !== null && after !== before) add('lock', lockAt);
        // Lock lost has no cue of its own; the soft falling "hm?" of a miss says it, a beat after the lock.
        if (lockLost) add(missCue, lockAt + visual.duration * LOST_AFTER_LOCK);
        break;
      }
      case 'HAMMER_FLY':
        if (!visual.hit) add('bonkMiss', 0);
        break;
      case 'WOBBLE':
        add('bonkMiss', 0);
        break;
      case 'LABEL':
        if (visual.label === 'BONK') add('bonkHit', delayOf(visual));
        else if (visual.label === 'BLOCKED') add('notAllowed', delayOf(visual));
        break;
      case 'POP_OUT':
        add('popOut', delayOf(visual) + Math.min(POP_AFTER_KNOCK_MS, 0.2 * tickMs));
        break;
      case 'POP_IN':
        add('clone', 0);
        break;
      case 'SHAKE':
        add('notAllowed', 0);
        break;
      case 'BUMP':
        add('shell', 0);
        break;
      case 'SLIDE':
        if (visual.moved) add('slide', 0);
        break;
    }
  }

  // Critters fall asleep at the end of nearly every turn, so the trailing Zzz after another action stays silent;
  // only the Sleep effect itself makes a sound. It does not depend on the Zzz label, which is dropped at fast speeds.
  if (effect.type === 'SLEEP_ZZZ' && state.critters[effect.critterId]?.status === 'SLEEPING') add('sleep', 0);

  return out.sort((a, b) => a.delayMs - b.delayMs);
};
