import { animate } from 'animejs';
import type { JSAnimation } from 'animejs';
import { useEffect } from 'react';
import { useThemeStore } from '../store/themeStore';
import { THEME_IDS } from '../ui/theme/themes';
import type { ThemeId } from '../ui/theme/themes';
import { createThemeSwap } from './critters/themeSwap';
import { settleEffects } from './effectBridge';
import { useSceneRegistry } from './sceneRegistry';
import { useSceneThemeStore } from './sceneThemeStore';
import { setParticleFade, getParticleFade } from './stage/particleFade';
import { getStageController } from './stage/stageBridge';
import { getTileController } from './stage/tileBridge';
import { squashThemeGroups, themeGroupScale } from './stage/themeGroups';
import { GROW_MS, MIN_POP_SCALE, SHRINK_MS, TOTAL_MS, MIDPOINT_MS, easeOutBack, phaseProgress, transitionFrame } from './stage/transitionPlan';

const prefersReducedMotion = (): boolean => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** How long it takes to bring things back when the player switches back to the theme that is still showing. */
const RECOVER_MS = 200;

/**
 * The one coordinated theme change (themed-scene-fx design section 8). It owns the whole switch, so the stage, tiles, frame,
 * props, particles and creatures cannot drift apart:
 *
 *  1. finish any running effect, then the creatures shrink (160 ms);
 *  2. when they are gone, `sceneThemeId` flips, so every model, texture and look in the scene changes while nothing is visible;
 *  3. while that happens a 450 ms clock fades the lights, fog and tile colors, squashes the old frame and props away, pops
 *     the new ones up and fades the particles out and back in;
 *  4. at 260 ms the creatures grow in as the new models.
 *
 * A token and one clock guard every callback: a new switch cancels the one in progress and continues from wherever things
 * are (every part starts from its current value), so the final theme always wins and nothing is left half-way.
 * Under reduced motion the final state is applied at once. Nothing here uses React state or `useFrame`.
 * This replaced the temporary `themeEpoch` subscriptions in the stage and the tiles, and the standalone creature swap.
 */
export function ThemeTransition() {
  const registry = useSceneRegistry();

  useEffect(() => {
    if (!registry) return undefined;
    const swap = createThemeSwap(registry);
    let token = 0;
    let clock: JSAnimation | null = null;

    const sceneTheme = (): ThemeId => useSceneThemeStore.getState().sceneThemeId;
    const setScene = (id: ThemeId): void => useSceneThemeStore.getState().setSceneThemeId(id);

    const stop = (): void => {
      clock?.cancel();
      clock = null;
      swap.cancel();
    };

    /** The resting look of a theme: lights, tiles, full-size props and frame, full particles. */
    const settleVisuals = (themeId: ThemeId): void => {
      getStageController()?.snapTo(themeId);
      getTileController()?.snapTo(themeId);
      for (const id of THEME_IDS) squashThemeGroups(id, 1);
      setParticleFade(1);
    };

    const start = (): void => {
      token += 1;
      const mine = token;
      stop();
      const target = useThemeStore.getState().themeId;
      settleEffects();

      if (prefersReducedMotion()) {
        setScene(target);
        settleVisuals(target);
        swap.grow(0);
        return;
      }

      const stage = getStageController();
      const tiles = getTileController();
      stage?.begin(target);
      tiles?.begin(target);

      const outgoing = sceneTheme();
      const sameTheme = outgoing === target; // switched back before the scene had changed
      const outgoingFrom = themeGroupScale(outgoing);
      const targetFrom = themeGroupScale(target);
      const particlesFrom = getParticleFade();
      let flipped = sameTheme;
      let grown = sameTheme;

      if (sameTheme) {
        swap.grow(GROW_MS);
      } else {
        // Everything of the new theme starts hidden, ready to pop up after the flip.
        squashThemeGroups(target, MIN_POP_SCALE);
        swap.shrink(SHRINK_MS, () => {
          if (mine !== token) return;
          setScene(target);
          flipped = true;
        });
      }

      const finish = (): void => {
        if (mine !== token) return;
        clock = null;
        if (!flipped) {
          setScene(target);
          flipped = true;
        }
        if (!grown) {
          grown = true;
          swap.grow(0);
        }
        settleVisuals(target);
      };

      const progress = { ms: 0 };
      clock = animate(progress, {
        ms: [0, TOTAL_MS],
        duration: TOTAL_MS,
        ease: 'linear',
        onUpdate: () => {
          if (mine !== token) return;
          const ms = progress.ms;
          const frame = transitionFrame(ms);
          stage?.apply(frame.stage);
          tiles?.apply(frame.stage);
          if (sameTheme) {
            const back = easeOutBack(phaseProgress(ms, 0, RECOVER_MS));
            squashThemeGroups(target, Math.min(1, targetFrom + (1 - targetFrom) * back));
            setParticleFade(particlesFrom + (1 - particlesFrom) * phaseProgress(ms, 0, RECOVER_MS));
          } else {
            squashThemeGroups(outgoing, Math.max(MIN_POP_SCALE, outgoingFrom * frame.outgoing));
            squashThemeGroups(target, frame.incoming);
            setParticleFade(ms < MIDPOINT_MS ? particlesFrom * frame.particles : frame.particles);
          }
          if (frame.grow && flipped && !grown) {
            grown = true;
            swap.grow(GROW_MS);
          }
        },
        onComplete: finish,
      });
      // `animate` may finish at once in some environments; make sure the end state is applied exactly once.
      if (clock.completed) finish();
    };

    // The scene may have been created after a theme change (or restored): catch up without animation.
    const initial = useThemeStore.getState().themeId;
    setScene(initial);
    settleVisuals(initial);

    const unsubscribe = useThemeStore.subscribe((state) => state.themeEpoch, start);
    return () => {
      token += 1;
      unsubscribe();
      stop();
      swap.grow(0);
      for (const id of THEME_IDS) squashThemeGroups(id, 1);
      setParticleFade(1);
    };
  }, [registry]);

  return null;
}
