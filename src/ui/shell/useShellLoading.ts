import { useEffect, useState } from 'react';
import { setBoardReadyHandlers } from '../../scene/boardReady';
import { useScreenStore } from '../../store/screenStore';
import type { Screen } from '../../store/screenStore';
import { boardLoading, webglAvailable } from '../loading/boardLoading';
import { FONT_WAIT_LIMIT_MS, LOADING_FADE_OUT_MS } from '../loading/loadingModel';

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export type AppStartPhase = 'visible' | 'leaving' | 'gone';

/**
 * The loading screen of the app start (requirement 8.3). It continues the splash from `index.html`, so it is on
 * screen from the first React render (no wait, unlike a later loading screen), and it leaves, fading for 250 ms
 * (at once under reduced motion), when the home screen has been drawn and the display font has loaded, with a
 * 3 s limit on the font.
 */
export function useAppStartLoading(): AppStartPhase {
  const [phase, setPhase] = useState<AppStartPhase>('visible');

  useEffect(() => {
    let cancelled = false;
    const frames: number[] = [];
    const timeouts: number[] = [];
    const frame = (callback: () => void): void => {
      frames.push(window.requestAnimationFrame(callback));
    };
    const wait = (ms: number): Promise<void> => new Promise((resolve) => timeouts.push(window.setTimeout(resolve, ms)));

    // Two frames: the home screen has been laid out and drawn, and the font it asks for has started to load.
    frame(() =>
      frame(() => {
        const fonts = typeof document.fonts === 'object' ? document.fonts.ready.then(() => undefined) : Promise.resolve();
        void Promise.race([fonts, wait(FONT_WAIT_LIMIT_MS)]).then(() => {
          if (cancelled) return;
          if (prefersReducedMotion()) {
            setPhase('gone');
            return;
          }
          setPhase('leaving');
          timeouts.push(window.setTimeout(() => setPhase('gone'), LOADING_FADE_OUT_MS));
        });
      }),
    );

    return () => {
      cancelled = true;
      for (const handle of frames) window.cancelAnimationFrame(handle);
      for (const handle of timeouts) window.clearTimeout(handle);
    };
  }, []);

  return phase;
}

/**
 * The first entry to the game screen (requirement 8.4, decision D55). The board loading starts the moment the
 * screen becomes `game` (so its screen shows in the same render). The game screen itself is mounted two animation
 * frames later, so the loading screen has been painted before the heavy 3D start can block the page. If WebGL does
 * not exist at all, the game screen is never mounted and the friendly message shows. Returns whether the game
 * screen is mounted; once it is, it stays mounted.
 */
export function useGameMount(screen: Screen): boolean {
  const [mounted, setMounted] = useState(false);

  // Start the loading as part of the screen change itself, before React renders the new screen.
  useEffect(() => {
    const start = (current: Screen): void => {
      if (current === 'game') boardLoading.start();
    };
    start(useScreenStore.getState().screen);
    return useScreenStore.subscribe((state, previous) => {
      if (state.screen !== previous.screen) start(state.screen);
    });
  }, []);

  // The scene reports back through plain callbacks.
  useEffect(() => {
    setBoardReadyHandlers({
      ready: () => boardLoading.finish(),
      lost: () => {
        console.error('The 3D scene lost its WebGL context.');
        boardLoading.fail();
      },
    });
    return () => setBoardReadyHandlers(null);
  }, []);

  useEffect(() => {
    if (screen !== 'game' || mounted) return undefined;
    if (!webglAvailable()) {
      console.error('WebGL is not available in this browser.');
      boardLoading.fail();
      return undefined;
    }
    let second = 0;
    const first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => setMounted(true));
    });
    return () => {
      window.cancelAnimationFrame(first);
      window.cancelAnimationFrame(second);
    };
  }, [screen, mounted]);

  return mounted;
}
