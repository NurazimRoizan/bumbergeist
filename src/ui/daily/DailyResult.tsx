import { animate, stagger } from 'animejs';
import { Star } from '@phosphor-icons/react';
import { useLayoutEffect, useRef } from 'react';
import { getAudio } from '../../audio';
import { useDailyStore } from '../../daily/dailyRuntime';
import type { DailyRunResult } from '../../daily/dailyStore';
import { puzzleToLevel } from '../../daily/puzzle';
import { useScreenStore } from '../../store/screenStore';
import { starGoalText } from '../campaign/resultCopy';

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The daily part of the winner banner (daily-puzzle requirement 4.5, D107, D108): after a win the stars of this match
 * (popping in one by one, none under reduced motion), the streak and what 3 stars needs; after a loss a friendly line.
 * Buttons: Done and Play again after a win (the second win of a day is practice and leaves the streak alone), Today's
 * puzzle and Try again after a loss. No hint and no reward beyond the streak and the stars.
 */
export function DailyResult({ result }: { result: DailyRunResult }) {
  const puzzle = useDailyStore((s) => s.puzzle);
  const starsRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const row = starsRef.current;
    if (!row || prefersReducedMotion()) return undefined;
    const earned = row.querySelectorAll<HTMLElement>('.campaign-result__star--on');
    if (earned.length === 0) return undefined;
    const animation = animate(earned, { scale: [0, 1.25, 1], opacity: [0, 1], duration: 420, delay: stagger(450, { start: 250 }), ease: 'outBack' });
    return () => {
      animation.cancel();
    };
  }, [result.matchId]);

  const toDaily = (): void => {
    getAudio().play('uiTap');
    useScreenStore.getState().goDaily();
  };
  const retry = (): void => {
    if (useDailyStore.getState().retry()) getAudio().play('uiTap'); // after the edit
  };

  const streakLine = result.firstWin
    ? result.streak === 1
      ? 'Streak started: 1 day!'
      : `${result.streak} day streak!`
    : `Just for fun. Your streak stays at ${result.streak}.`;

  return (
    <>
      {result.won && (
        <span ref={starsRef} className="campaign-result__stars" role="img" aria-label={`${result.stars} of 3 stars`}>
          {[1, 2, 3].map((n) => (
            <Star key={n} size={40} weight={n <= result.stars ? 'fill' : 'bold'} className={n <= result.stars ? 'campaign-result__star--on' : 'campaign-result__star--off'} aria-hidden="true" />
          ))}
        </span>
      )}
      {result.won ? <span className="campaign-result__line">{streakLine}</span> : <span className="campaign-result__line">Not this time. Try again!</span>}
      {result.won && result.stars < 3 && puzzle !== null && <span className="campaign-result__line">{starGoalText(puzzleToLevel(puzzle))}</span>}
      <div className="winner-banner__actions winner-banner__actions--campaign">
        {result.won ? (
          <>
            <button type="button" className="nb-button winner-banner__button" onClick={retry}>
              Play again
            </button>
            <button type="button" className="nb-button nb-button--go winner-banner__button" onClick={toDaily}>
              Done
            </button>
          </>
        ) : (
          <>
            <button type="button" className="nb-button winner-banner__button" onClick={toDaily}>
              Today&apos;s puzzle
            </button>
            <button type="button" className="nb-button nb-button--go winner-banner__button" onClick={retry}>
              Try again
            </button>
          </>
        )}
      </div>
    </>
  );
}