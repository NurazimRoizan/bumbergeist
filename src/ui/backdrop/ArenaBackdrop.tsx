import { animate } from 'animejs';
import type { JSAnimation } from 'animejs';
import { useEffect, useRef } from 'react';
import { isGameScreenHidden, onPageIdleChange } from '../../scene/pageActivity';
import { useThemeStore } from '../../store/themeStore';
import { layoutBubbles, layoutStars, layoutWisps } from './backdropConfig';

const STARS = layoutStars();
const WISPS = layoutWisps();
const BUBBLES = layoutBubbles();

const prefersReducedMotion = (): MediaQueryList | null =>
  typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

/**
 * Two decorative layers around the transparent 3D canvas (decision D12):
 *  - `ArenaBackdrop`: the sky behind it (gradient, moon, stars, sun glow).
 *  - `ArenaAtmosphere`: drifting wisps (dark) or rising bubbles (light) IN FRONT of it, so they float over
 *    the board for the spooky or soapy mood. It has no pointer events, so taps still reach the tiles.
 * Pure CSS and SVG, no images. `key={themeId}` remounts a layer on a theme switch, which cancels the old
 * animations with their elements.
 *
 * Ambient motion is anime.js on element refs (opacity and transform only). React sets only the fixed
 * position and size in `style`; it never touches the animated properties, so a re-render cannot snap them back.
 * Motion is skipped under reduced motion and paused while the tab is hidden.
 */
/** Both layers take `followGameScreen` (default true): the game screen's copy stops while the home screen covers it; the home screen's own copy passes false and keeps moving. */
interface LayerProps {
  followGameScreen?: boolean;
}

export function ArenaBackdrop({ followGameScreen = true }: LayerProps) {
  const themeId = useThemeStore((s) => s.themeId);
  return themeId === 'spooky-dark' ? <NightSky key={themeId} followGameScreen={followGameScreen} /> : <BathSky key={themeId} />;
}

export function ArenaAtmosphere({ followGameScreen = true }: LayerProps) {
  const themeId = useThemeStore((s) => s.themeId);
  return themeId === 'spooky-dark' ? (
    <Wisps key={themeId} followGameScreen={followGameScreen} />
  ) : (
    <Bubbles key={themeId} followGameScreen={followGameScreen} />
  );
}

/**
 * Runs `build` once motion is allowed, and keeps it paused or stopped as the tab and the OS setting change.
 * While the home screen covers the game screen (`followGameScreen`), the layer is stopped, not just paused: the
 * game screen is `display: none` then, and a bubble layer built at zero height would rise by the wrong distance.
 * It is built again, at its real size, when the game screen comes back.
 */
function useAmbientMotion(
  root: React.RefObject<HTMLDivElement | null>,
  build: (root: HTMLDivElement) => JSAnimation[],
  followGameScreen: boolean,
): void {
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let animations: JSAnimation[] = [];
    const reduced = prefersReducedMotion();
    const coveredByHome = (): boolean => followGameScreen && isGameScreenHidden();

    const start = (): void => {
      if (animations.length > 0 || reduced?.matches === true || coveredByHome()) return;
      animations = build(element);
      if (document.hidden) for (const a of animations) a.pause();
    };
    const stop = (): void => {
      for (const a of animations) a.cancel();
      animations = [];
    };
    const onIdleChange = (): void => {
      if (coveredByHome()) {
        stop();
        return;
      }
      if (reduced?.matches !== true) start();
      for (const a of animations) {
        if (document.hidden) a.pause();
        else a.play();
      }
    };
    const onMotionSetting = (): void => {
      if (reduced?.matches === true) stop();
      else start();
    };

    start();
    const stopListening = onPageIdleChange(onIdleChange);
    reduced?.addEventListener('change', onMotionSetting);
    return () => {
      stopListening();
      reduced?.removeEventListener('change', onMotionSetting);
      stop();
    };
  }, [root, build, followGameScreen]);
}

const nodes = (root: HTMLElement, selector: string): HTMLElement[] => Array.from(root.querySelectorAll<HTMLElement>(selector));

/** Starts an animation part-way through its loop, so the sky is already populated on load. */
const startAt = (animation: JSAnimation, phase: number, durationMs: number): JSAnimation => animation.seek(phase * durationMs);

const buildStars = (root: HTMLDivElement): JSAnimation[] =>
  nodes(root, '.backdrop-star').map((el, i) => {
    const star = STARS[i];
    return animate(el, {
      opacity: [0.2, 1],
      duration: star?.twinkleMs ?? 2400,
      delay: star?.delayMs ?? 0,
      loop: true,
      alternate: true,
      ease: 'inOutSine',
    });
  });

const buildWisps = (root: HTMLDivElement): JSAnimation[] =>
  nodes(root, '.backdrop-wisp').flatMap((el, i) => {
    const wisp = WISPS[i];
    if (!wisp) return [];
    // Travels the whole arena width and wraps; fades in and out at the edges so the wrap is never seen.
    // Percent units are of the wisp's own width, so the path stays right if the window is resized.
    const cross = animate(el, {
      translateX: ['-100%', `${10000 / wisp.widthPct}%`],
      opacity: [0, 1, 1, 0],
      duration: wisp.crossMs,
      loop: true,
      ease: 'linear',
    });
    const bob = animate(el, {
      translateY: [-wisp.bobPx, wisp.bobPx],
      duration: wisp.bobMs,
      loop: true,
      alternate: true,
      ease: 'inOutSine',
    });
    return [startAt(cross, wisp.phase, wisp.crossMs), startAt(bob, wisp.phase, wisp.bobMs)];
  });

const buildBubbles = (root: HTMLDivElement): JSAnimation[] => {
  const rise = root.clientHeight + 60;
  return nodes(root, '.backdrop-bubble').flatMap((el, i) => {
    const bubble = BUBBLES[i];
    if (!bubble) return [];
    const animation = animate(el, {
      translateY: [0, -rise],
      translateX: [0, bubble.swayPx],
      opacity: [0, 0.9, 0.9, 0],
      duration: bubble.riseMs,
      loop: true,
      ease: 'linear',
    });
    return [startAt(animation, bubble.phase, bubble.riseMs)];
  });
};

function NightSky({ followGameScreen }: Required<LayerProps>) {
  const root = useRef<HTMLDivElement>(null);
  useAmbientMotion(root, buildStars, followGameScreen);
  return (
    <div ref={root} className="arena-backdrop arena-backdrop--night" aria-hidden="true">
      <svg className="backdrop-moon" viewBox="0 0 64 64" focusable="false">
        <path d="M44 6a28 28 0 1 0 14 38A24 24 0 0 1 44 6z" />
      </svg>
      {STARS.map((s, i) => (
        <span key={`s${i}`} className="backdrop-star" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.size, height: s.size }} />
      ))}
    </div>
  );
}

function BathSky() {
  return (
    <div className="arena-backdrop arena-backdrop--bath" aria-hidden="true">
      <span className="backdrop-sun" />
    </div>
  );
}

function Wisps({ followGameScreen }: Required<LayerProps>) {
  const root = useRef<HTMLDivElement>(null);
  useAmbientMotion(root, buildWisps, followGameScreen);
  return (
    <div ref={root} className="arena-atmosphere" aria-hidden="true">
      {WISPS.map((w, i) => (
        <span
          key={`w${i}`}
          className="backdrop-wisp"
          style={{ top: `${w.y}%`, width: `${w.widthPct}%`, ['--rest-left' as string]: `${4 + ((i * 29) % 40)}%` }}
        />
      ))}
    </div>
  );
}

function Bubbles({ followGameScreen }: Required<LayerProps>) {
  const root = useRef<HTMLDivElement>(null);
  useAmbientMotion(root, buildBubbles, followGameScreen);
  return (
    <div ref={root} className="arena-atmosphere" aria-hidden="true">
      {BUBBLES.map((b, i) => (
        <span
          key={`b${i}`}
          className="backdrop-bubble"
          style={{ left: `${b.x}%`, width: b.size, height: b.size, ['--rest' as string]: `${8 + ((i * 53) % 70)}%` }}
        />
      ))}
    </div>
  );
}