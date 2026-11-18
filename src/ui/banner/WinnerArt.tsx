import { animate } from 'animejs';
import type { JSAnimation } from 'animejs';
import { useEffect, useRef } from 'react';
import type { SpeciesKey, ThemeId } from '../theme/themes';
import { Crab, Duck, Ghost, Pumpkin } from './winnerFigures';
import { winnerFigureKey } from './winnerFigureKeys';
import type { FigureKey } from './winnerFigureKeys';

const FIGURES: Readonly<Record<FigureKey, () => React.JSX.Element>> = { ghost: Ghost, pumpkin: Pumpkin, duck: Duck, crab: Crab };

/** The winning mother with two little ones (see winnerFigures.tsx for the drawings). */
const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The winning mother with two little ones. Mounted only while the banner shows, so the pop-in plays once per
 * win. The motion is anime.js on this element's ref (never React props); both animations are cancelled on unmount.
 */
export function WinnerArt({ themeId, species }: { themeId: ThemeId; species: SpeciesKey }) {
  const ref = useRef<HTMLSpanElement>(null);
  const key = winnerFigureKey(themeId, species);
  const Figure = key === null ? null : FIGURES[key];

  useEffect(() => {
    const element = ref.current;
    if (!element || prefersReducedMotion()) return;
    const animations: JSAnimation[] = [
      animate(element, { scale: [0.6, 1.08, 1], rotate: [-4, 3, 0], duration: 600, ease: 'outBack' }),
      animate(element, { translateY: [0, -6], duration: 1100, delay: 600, loop: true, alternate: true, ease: 'inOutSine' }),
    ];
    return () => {
      for (const a of animations) a.cancel();
    };
  }, []);

  if (!Figure) return null;
  return (
    <span ref={ref} className="winner-art" aria-hidden="true">
      <FigureTrio themeId={themeId} species={species} />
    </span>
  );
}

/** The mother and two little ones of a species as one SVG (also the home screen's mascot). Null when there is none. */
export function FigureTrio({ themeId, species }: { themeId: ThemeId; species: SpeciesKey }) {
  const key = winnerFigureKey(themeId, species);
  const Figure = key === null ? null : FIGURES[key];
  if (!Figure) return null;
  return (
    <svg viewBox="0 0 290 160" focusable="false">
      <g transform="translate(92 84) scale(0.95)">
        <Figure />
      </g>
      <g transform="translate(204 110) scale(0.5)">
        <Figure />
      </g>
      <g transform="translate(256 120) scale(0.4)">
        <Figure />
      </g>
    </svg>
  );
}

/** One mother of a species, centred in a 140 x 172 box (the loading screen and its splash twin in index.html). Null when there is none. */
export function FigureSolo({ themeId, species }: { themeId: ThemeId; species: SpeciesKey }) {
  const key = winnerFigureKey(themeId, species);
  const Figure = key === null ? null : FIGURES[key];
  if (!Figure) return null;
  return (
    <svg viewBox="-70 -86 140 172" focusable="false">
      <Figure />
    </svg>
  );
}
