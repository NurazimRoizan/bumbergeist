import { animate } from 'animejs';
import type { AnimationParams, JSAnimation } from 'animejs';
import type { IdlePlan } from './idlePlan';

/**
 * Idle loops for the Critters (themed-critters design section 5).
 *
 * One anime.js animation per visible segment, on its VISUAL ROOT only (never the segment group, which the effect
 * runner owns). The animation mutates a small pose object and copies it onto the root, so no React state or
 * React-bound prop is involved. The glowing face of the pumpkin flickers through one shared animation per
 * material (reference counted), so it costs nothing per segment.
 */

/** The parts of a three.js Object3D the idle loop touches (so tests can use a plain object). */
export interface IdleRoot {
  readonly position: { x: number; y: number };
  readonly rotation: { z: number };
  readonly scale: { y: number };
}

/** A glowing, unlit material: only its color is dimmed. */
export interface IdleGlowTarget {
  readonly color: { r: number; g: number; b: number };
}

export interface IdleHandle {
  stop(): void;
}

/** Why every idle loop may be paused. The loops resume when no reason is left. */
export type IdleSuspendReason = 'hidden' | 'reducedMotion' | 'swap' | 'screen';

interface Pose {
  x: number;
  y: number;
  rz: number;
  sy: number;
}

interface Segment {
  readonly root: IdleRoot;
  readonly plan: IdlePlan;
  readonly glows: readonly IdleGlowTarget[];
  readonly rest: Pose;
  animation: JSAnimation | null;
  releaseGlows: (() => void) | null;
}

interface SharedGlow {
  count: number;
  readonly base: { r: number; g: number; b: number };
  readonly animation: JSAnimation;
}

/** The visual root's resting pose: the constants the JSX gives it. (Not read from the root, which may be mid-swap.) */
const NEUTRAL_POSE: Readonly<Pose> = { x: 0, y: 0, rz: 0, sy: 1 };

const segments = new Set<Segment>();
const sharedGlows = new Map<IdleGlowTarget, SharedGlow>();
const reasons = new Set<IdleSuspendReason>();
let listening = false;

const acquireGlow = (target: IdleGlowTarget, plan: IdlePlan): (() => void) | null => {
  if (!plan.glow) return null;
  const { min, max } = plan.glow;
  let shared = sharedGlows.get(target);
  if (!shared) {
    const base = { r: target.color.r, g: target.color.g, b: target.color.b };
    const level = { k: max };
    const animation = animate(level, {
      k: [max, min],
      duration: plan.periodMs,
      loop: true,
      alternate: true,
      ease: 'inOutQuad',
      onUpdate: () => {
        target.color.r = base.r * level.k;
        target.color.g = base.g * level.k;
        target.color.b = base.b * level.k;
      },
    });
    shared = { count: 0, base, animation };
    sharedGlows.set(target, shared);
  }
  shared.count += 1;
  return () => {
    const current = sharedGlows.get(target);
    if (!current) return;
    current.count -= 1;
    if (current.count > 0) return;
    current.animation.cancel();
    target.color.r = current.base.r;
    target.color.g = current.base.g;
    target.color.b = current.base.b;
    sharedGlows.delete(target);
  };
};

const applyPose = (root: IdleRoot, pose: Pose): void => {
  root.position.x = pose.x;
  root.position.y = pose.y;
  root.rotation.z = pose.rz;
  root.scale.y = pose.sy;
};

const run = (segment: Segment): void => {
  if (segment.animation || reasons.size > 0) return;
  const { plan, rest, root } = segment;
  const pose: Pose = { ...rest };
  const props: AnimationParams = {
    duration: plan.periodMs,
    loop: true,
    alternate: true,
    ease: 'inOutSine',
    onUpdate: () => applyPose(root, pose),
  };
  // Only the axes this character moves on; the others stay at rest.
  if (plan.bob > 0) props.y = [rest.y - plan.bob, rest.y + plan.bob];
  if (plan.shuffle > 0) props.x = [rest.x - plan.shuffle, rest.x + plan.shuffle];
  if (plan.sway > 0) props.rz = [rest.rz - plan.sway, rest.rz + plan.sway];
  if (plan.squash > 0) props.sy = [rest.sy - plan.squash, rest.sy + plan.squash];
  segment.animation = animate(pose, props);
  segment.animation.seek(plan.phaseMs);
  const releases = segment.glows.map((target) => acquireGlow(target, plan));
  segment.releaseGlows = () => {
    for (const release of releases) release?.();
  };
};

/** Cancels the animation. `resetPose` puts the root back at rest (not wanted while a theme swap owns the scale). */
const halt = (segment: Segment, resetPose: boolean): void => {
  segment.animation?.cancel();
  segment.animation = null;
  segment.releaseGlows?.();
  segment.releaseGlows = null;
  if (resetPose) applyPose(segment.root, segment.rest);
};

const refresh = (): void => {
  const paused = reasons.size > 0;
  const keepScale = reasons.has('swap');
  for (const segment of segments) {
    if (paused) halt(segment, !keepScale);
    else run(segment);
  }
};

export const suspendIdle = (reason: IdleSuspendReason): void => {
  if (reasons.has(reason)) return;
  reasons.add(reason);
  refresh();
};

export const resumeIdle = (reason: IdleSuspendReason): void => {
  if (!reasons.delete(reason)) return;
  refresh();
};

/** Hooks the page-level reasons (hidden tab, reduced motion) once. A no-op outside a browser. */
const listen = (): void => {
  if (listening) return;
  listening = true;
  if (typeof document !== 'undefined') {
    const sync = (): void => (document.hidden ? suspendIdle('hidden') : resumeIdle('hidden'));
    document.addEventListener('visibilitychange', sync);
    sync();
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = (): void => (query.matches ? suspendIdle('reducedMotion') : resumeIdle('reducedMotion'));
    query.addEventListener('change', sync);
    sync();
  }
};

/**
 * Starts an idle loop on a visual root. It runs unless the tab is hidden, the player prefers reduced motion or a
 * theme swap is in progress; it then rests in its neutral pose. Call `stop()` when the segment empties, changes
 * theme or unmounts.
 */
export const startIdle = (root: IdleRoot, plan: IdlePlan, glows: readonly IdleGlowTarget[] = []): IdleHandle => {
  listen();
  const segment: Segment = {
    root,
    plan,
    glows,
    rest: { ...NEUTRAL_POSE },
    animation: null,
    releaseGlows: null,
  };
  segments.add(segment);
  run(segment);
  return {
    stop: () => {
      if (!segments.delete(segment)) return;
      halt(segment, !reasons.has('swap'));
    },
  };
};

/** How many idle loops are alive (started and not stopped), running or paused. For tests and leak checks. */
export const activeIdleCount = (): number => segments.size;

/** How many of them are animating right now. For tests. */
export const runningIdleCount = (): number => {
  let running = 0;
  for (const segment of segments) if (segment.animation) running += 1;
  return running;
};

/** How many shared glow flickers are running. For tests. */
export const glowAnimationCount = (): number => sharedGlows.size;
