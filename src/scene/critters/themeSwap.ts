import { animate } from 'animejs';
import type { JSAnimation } from 'animejs';
import type { Object3D } from 'three';
import type { SceneRegistry } from '../sceneRegistry';
import { resumeIdle, suspendIdle } from './idle';

/**
 * Shrinks every creature's visual root away and grows it back (themed-critters design section 6). The scene
 * changes `sceneThemeId` between the two, so the models are replaced while invisible.
 *
 * Only visual roots move, never segment groups, so a swap in the middle of an effect cue does not disturb the cue.
 * Idle loops are suspended for the whole swap (they also write the root's pose) and resume when it ends.
 * Every call cancels the previous animation, and a token guards late callbacks, so a rapid toggle always ends
 * with scale 1 in the final theme.
 */
export interface ThemeSwap {
  /** Shrinks to nearly nothing; `onDone` runs when finished (not when cancelled). */
  shrink(ms: number, onDone?: () => void): void;
  /** Grows back to full size and lets idle resume. */
  grow(ms: number): void;
  /** Stops the running animation where it is. Does not resume idle; the next `grow` does. */
  cancel(): void;
}

const HIDDEN_SCALE = 0.01;

interface Start {
  readonly root: Object3D;
  readonly scale: number;
  readonly x: number;
  readonly y: number;
  readonly rz: number;
}

export const createThemeSwap = (registry: SceneRegistry): ThemeSwap => {
  let token = 0;
  let running: JSAnimation | null = null;

  const stopRunning = (): void => {
    running?.cancel();
    running = null;
  };

  const tween = (toScale: number, ms: number, ease: string, onDone?: () => void): void => {
    token += 1;
    const mine = token;
    stopRunning();
    // Start from wherever each root is now, so a swap interrupted halfway continues smoothly.
    const starts: Start[] = [...registry.visualRoots.values()].map((root) => ({
      root,
      scale: root.scale.x,
      x: root.position.x,
      y: root.position.y,
      rz: root.rotation.z,
    }));
    const apply = (t: number): void => {
      for (const s of starts) {
        const scale = s.scale + (toScale - s.scale) * t;
        s.root.scale.set(scale, scale, scale);
        // Settle any idle offset toward rest while shrinking, so nothing pops when the models change.
        s.root.position.x = s.x * (1 - t);
        s.root.position.y = s.y * (1 - t);
        s.root.rotation.z = s.rz * (1 - t);
      }
    };
    const finish = (): void => {
      if (mine !== token) return;
      running = null;
      apply(1);
      onDone?.();
    };
    if (ms <= 0) {
      finish();
      return;
    }
    const progress = { t: 0 };
    running = animate(progress, {
      t: 1,
      duration: ms,
      ease,
      onUpdate: () => {
        if (mine === token) apply(progress.t);
      },
      onComplete: finish,
    });
  };

  return {
    shrink(ms, onDone) {
      suspendIdle('swap');
      tween(HIDDEN_SCALE, ms, 'inBack', onDone);
    },
    grow(ms) {
      suspendIdle('swap');
      tween(1, ms, 'outBack', () => resumeIdle('swap'));
    },
    cancel() {
      token += 1;
      stopRunning();
    },
  };
};
