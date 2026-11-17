import { animate } from 'animejs';
import type { JSAnimation } from 'animejs';
import type { BufferGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Sprite } from 'three';
import { stepCell } from '../core';
import { areGridAdjacent } from '../store/viewModel';
import { BADGE_ASPECT } from './badgeTextures';
import { cellToWorld } from './boardLayout';
import type { Cue, EffectPlan, OverlayLabel } from './effects';

const LABEL_HEIGHT = 0.42;
const LABEL_BASE_Y = 0.95;
const LABEL_RISE = 0.45;
const RING_Y = 0.06;
/** The pooled POP_OUT puff is a sphere of radius POP_RADIUS (see EffectPlayer), so its center sits one radius up. */
const GHOST_Y = 0.35;
const HAMMER_START_Y = 1.0;
const HAMMER_PEAK_Y = 1.9;
const HAMMER_LAND_Y = 0.6;
const HAMMER_SIZE = 0.9;

/** The pooled, always-mounted objects effects borrow. All start hidden. */
export interface OverlayObjects {
  ring: Mesh<RingGeometry, MeshBasicMaterial>;
  /** Soft puffs of smoke (dark) or bubbles (light); the theme's look is applied to them by EffectPlayer. */
  ghosts: readonly Mesh<BufferGeometry, MeshStandardMaterial>[];
  labels: Readonly<Record<OverlayLabel, Sprite>>;
  hammer: Sprite;
}

export interface EffectRunner {
  /** Starts every cue of the plan. Call `settleAll` first when one may still be running. */
  run(plan: EffectPlan): void;
  /** Cancels running animations and returns every segment and overlay object to rest. */
  settleAll(): void;
}

/**
 * Plays animation plans by mutating three.js objects directly with animejs.
 * No React state is touched, so effects never cause a re-render.
 */
export const createEffectRunner = (
  segments: ReadonlyMap<number, Object3D>,
  overlay: OverlayObjects,
): EffectRunner => {
  let active: JSAnimation[] = [];
  /** Bumped by `settleAll` so a late completion callback cannot touch a newer effect. */
  let generation = 0;

  const track = (animation: JSAnimation): void => {
    active.push(animation);
  };

  const segmentsAt = (cells: readonly number[]): Object3D[] =>
    cells.flatMap((cell) => {
      const object = segments.get(cell);
      return object ? [object] : [];
    });

  const restoreSegments = (): void => {
    for (const [index, object] of segments) {
      const [x, y, z] = cellToWorld(index);
      object.position.set(x, y, z);
      object.scale.set(1, 1, 1);
      object.rotation.set(0, 0, 0);
    }
  };

  const hideOverlay = (): void => {
    overlay.ring.visible = false;
    for (const ghost of overlay.ghosts) ghost.visible = false;
    for (const sprite of Object.values(overlay.labels)) sprite.visible = false;
    overlay.hammer.visible = false;
  };

  const settleAll = (): void => {
    generation += 1;
    for (const animation of active) animation.cancel();
    active = [];
    restoreSegments();
    hideOverlay();
  };

  const hideWhenDone = (object: Object3D): (() => void) => {
    const mine = generation;
    return () => {
      if (mine === generation) object.visible = false;
    };
  };

  const playRing = (cue: Extract<Cue, { kind: 'RING' }>): void => {
    const { ring } = overlay;
    const [x, , z] = cellToWorld(cue.cell);
    ring.position.set(x, RING_Y, z);
    ring.scale.set(0.2, 0.2, 1);
    ring.material.opacity = 1;
    ring.visible = true;
    track(animate(ring.scale, { x: [0.2, 1.3], y: [0.2, 1.3], duration: cue.duration, ease: 'outQuad' }));
    track(
      animate(ring.material, {
        opacity: [1, 0],
        duration: cue.duration,
        ease: 'inQuad',
        onComplete: hideWhenDone(ring),
      }),
    );
  };

  const playLabel = (cue: Extract<Cue, { kind: 'LABEL' }>): void => {
    const sprite = overlay.labels[cue.label];
    const [x, , z] = cellToWorld(cue.cell);
    const width = LABEL_HEIGHT * BADGE_ASPECT;
    sprite.position.set(x, LABEL_BASE_Y, z);
    sprite.scale.set(0.001, 0.001, 1);
    sprite.material.opacity = 1;
    sprite.visible = true;
    const delay = cue.delay ?? 0;
    track(
      animate(sprite.scale, {
        x: [0.001, width],
        y: [0.001, LABEL_HEIGHT],
        delay,
        duration: cue.duration * 0.5,
        ease: 'outBack',
      }),
    );
    track(
      animate(sprite.position, {
        y: [LABEL_BASE_Y, LABEL_BASE_Y + LABEL_RISE],
        delay,
        duration: cue.duration,
        ease: 'outQuad',
      }),
    );
    track(
      animate(sprite.material, {
        opacity: [1, 0],
        delay: delay + cue.duration * 0.6,
        duration: cue.duration * 0.4,
        ease: 'linear',
        onComplete: hideWhenDone(sprite),
      }),
    );
  };

  const playPopIn = (cue: Extract<Cue, { kind: 'POP_IN' }>): void => {
    for (const object of segmentsAt(cue.cells)) {
      object.scale.set(0.001, 0.001, 0.001);
      track(
        animate(object.scale, {
          x: [0.001, 1],
          y: [0.001, 1],
          z: [0.001, 1],
          duration: cue.duration,
          ease: 'outBack',
        }),
      );
    }
  };

  const playPopOut = (cue: Extract<Cue, { kind: 'POP_OUT' }>): void => {
    cue.cells.slice(0, overlay.ghosts.length).forEach((cell, i) => {
      const ghost = overlay.ghosts[i];
      if (!ghost) return;
      const [x, , z] = cellToWorld(cell);
      ghost.position.set(x, GHOST_Y, z);
      ghost.scale.set(1, 1, 1);
      ghost.material.opacity = 1;
      ghost.visible = true;
      // The ghost stands in for the target until the hammer lands (delay), then pops away.
      const delay = cue.delay ?? 0;
      track(
        animate(ghost.scale, {
          x: [1, 1.5],
          y: [1, 1.5],
          z: [1, 1.5],
          delay,
          duration: cue.duration,
          ease: 'outQuad',
        }),
      );
      track(
        animate(ghost.material, {
          opacity: [1, 0],
          delay,
          duration: cue.duration,
          ease: 'inQuad',
          onComplete: hideWhenDone(ghost),
        }),
      );
    });
  };

  const playWobble = (cue: Extract<Cue, { kind: 'WOBBLE' }>): void => {
    for (const object of segmentsAt([cue.cell])) {
      track(
        animate(object.rotation, {
          z: [{ to: 0.18 }, { to: -0.18 }, { to: 0.1 }, { to: 0 }],
          duration: cue.duration,
          ease: 'inOutSine',
        }),
      );
    }
  };

  const playShake = (cue: Extract<Cue, { kind: 'SHAKE' }>): void => {
    for (const cell of cue.cells) {
      const object = segments.get(cell);
      if (!object) continue;
      const [restX] = cellToWorld(cell);
      track(
        animate(object.position, {
          x: [{ to: restX + 0.12 }, { to: restX - 0.12 }, { to: restX + 0.07 }, { to: restX }],
          duration: cue.duration,
          ease: 'inOutSine',
        }),
      );
    }
  };

  const playBump = (cue: Extract<Cue, { kind: 'BUMP' }>): void => {
    for (const object of segmentsAt([cue.cell])) {
      track(
        animate(object.scale, {
          x: [{ to: 1.3 }, { to: 1 }],
          y: [{ to: 1.3 }, { to: 1 }],
          z: [{ to: 1.3 }, { to: 1 }],
          duration: cue.duration,
          ease: 'outBack',
        }),
      );
    }
  };

  const playSlide = (cue: Extract<Cue, { kind: 'SLIDE' }>): void => {
    if (cue.moved) {
      // The snake moved one step: segment i now stands where segment i - 1 stood, and the
      // tail left `vacated`. So segment i came from the cell of segment i + 1 (the last one
      // from `vacated`). Tween each group in from there, unless the step wrapped a board edge.
      cue.cells.forEach((cell, i) => {
        const object = segments.get(cell);
        const from = i + 1 < cue.cells.length ? cue.cells[i + 1] : cue.vacated;
        if (!object || from === undefined || from === null || !areGridAdjacent(cell, from)) return;
        const [x, , z] = cellToWorld(cell);
        const [fx, , fz] = cellToWorld(from);
        track(animate(object.position, { x: [fx, x], z: [fz, z], duration: cue.duration, ease: 'outCubic' }));
      });
      return;
    }
    // Blocked: the head nudges toward the blocked tile and bounces back.
    const head = cue.cells[0];
    if (head === undefined) return;
    const object = segments.get(head);
    const target = stepCell(head, cue.direction, 1);
    if (!object || !areGridAdjacent(head, target)) return;
    const [x, , z] = cellToWorld(head);
    const [tx, , tz] = cellToWorld(target);
    track(
      animate(object.position, {
        x: [{ to: x + (tx - x) * 0.25 }, { to: x }],
        z: [{ to: z + (tz - z) * 0.25 }, { to: z }],
        duration: cue.duration,
        ease: 'outQuad',
      }),
    );
  };
  const playHammer = (cue: Extract<Cue, { kind: 'HAMMER_FLY' }>): void => {
    const { hammer } = overlay;
    const [fx, , fz] = cellToWorld(cue.from);
    const [tx, , tz] = cellToWorld(cue.to);
    // A hit lands on the target tile; a miss falls short of it (the reach ran out).
    const reach = cue.hit ? 1 : 0.55;
    const x = fx + (tx - fx) * reach;
    const z = fz + (tz - fz) * reach;
    hammer.position.set(fx, HAMMER_START_Y, fz);
    hammer.scale.set(HAMMER_SIZE, HAMMER_SIZE, 1);
    hammer.material.opacity = 1;
    hammer.material.rotation = 0;
    hammer.visible = true;
    track(animate(hammer.position, { x: [fx, x], z: [fz, z], duration: cue.duration, ease: 'inOutQuad' }));
    track(
      animate(hammer.position, {
        y: [{ to: HAMMER_PEAK_Y }, { to: cue.hit ? HAMMER_LAND_Y : 0.3 }],
        duration: cue.duration,
        ease: 'inOutSine',
      }),
    );
    track(
      animate(hammer.material, {
        rotation: [0, cue.hit ? -Math.PI * 1.5 : Math.PI * 0.6],
        duration: cue.duration,
        ease: 'inQuad',
      }),
    );
    track(
      animate(hammer.material, {
        opacity: [1, cue.hit ? 1 : 0],
        delay: cue.duration * 0.7,
        duration: cue.duration * 0.3,
        ease: 'linear',
        onComplete: hideWhenDone(hammer),
      }),
    );
  };

  const playCue = (cue: Cue): void => {
    switch (cue.kind) {
      case 'RING':
        return playRing(cue);
      case 'LABEL':
        return playLabel(cue);
      case 'HAMMER_FLY':
        return playHammer(cue);
      case 'POP_IN':
        return playPopIn(cue);
      case 'POP_OUT':
        return playPopOut(cue);
      case 'WOBBLE':
        return playWobble(cue);
      case 'SHAKE':
        return playShake(cue);
      case 'BUMP':
        return playBump(cue);
      case 'SLIDE':
        return playSlide(cue);
    }
  };

  return {
    run(plan) {
      for (const cue of plan.cues) playCue(cue);
    },
    settleAll,
  };
};
