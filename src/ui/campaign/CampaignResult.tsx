import { animate, stagger } from 'animejs';
import { Lightbulb, Star } from '@phosphor-icons/react';
import { useLayoutEffect, useRef } from 'react';
import { getAudio } from '../../audio';
import { useCampaignStore } from '../../campaign/campaignRuntime';
import { levelById } from '../../campaign/levels';
import type { LevelResult } from '../../campaign/campaignStore';
import { getSticker } from '../../core';
import { useScreenStore } from '../../store/screenStore';
import { stickerName } from '../stickerCopy';
import { speedUnlockedText, starGoalText } from './resultCopy';

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The campaign part of the winner banner (campaign requirements 7.4 and 7.5): the stars of this match (popping in one
 * by one, 450 ms apart, none under reduced motion), the best so far, a new sticker, a new speed, how to earn 3 stars, the hint after
 * two losses in a row (D95), and the buttons: Next level and Map after a win, Try again and Map after a loss or a tie.
 */
export function CampaignResult({ result }: { result: LevelResult }) {
  const level = levelById(result.levelId);
  const starsRef = useRef<HTMLSpanElement>(null);
  const won = result.outcome.winner === 'PLAYER';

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

  if (!level) return null;

  const map = (): void => {
    getAudio().play('uiTap');
    useScreenStore.getState().goAdventure();
  };
  const retry = (): void => {
    if (useCampaignStore.getState().retry()) getAudio().play('uiTap'); // after the edit
  };
  const next = (): void => {
    if (useCampaignStore.getState().next()) getAudio().play('playStart'); // after the edit
  };

  const improved = won && result.stars > result.previousStars;
  const showHint = !won && result.lossStreak >= 2 && level.hint !== undefined;

  return (
    <>
      {won && (
        <span ref={starsRef} className="campaign-result__stars" role="img" aria-label={`${result.stars} of 3 stars`}>
          {[1, 2, 3].map((n) => (
            <Star
              key={n}
              size={40}
              weight={n <= result.stars ? 'fill' : 'bold'}
              className={n <= result.stars ? 'campaign-result__star--on' : 'campaign-result__star--off'}
              aria-hidden="true"
            />
          ))}
        </span>
      )}
      {won && result.previousStars > 0 && (
        <span className="campaign-result__line">{improved ? 'New best!' : `Your best: ${result.previousStars} ${result.previousStars === 1 ? 'star' : 'stars'}`}</span>
      )}
      {result.newStickers.map((type) => (
        <span key={type} className="campaign-result__new">
          <span aria-hidden="true">{getSticker(type).emoji}</span> New sticker! {stickerName(type)}
        </span>
      ))}
      {result.unlockedSpeed !== null && result.unlockedSpeed !== 1 && (
        <span className="campaign-result__new">{speedUnlockedText(result.unlockedSpeed)}</span>
      )}
      {won && result.stars < 3 && <span className="campaign-result__line">{starGoalText(level)}</span>}
      {showHint && (
        <span className="campaign-result__hint">
          <Lightbulb size={20} weight="bold" aria-hidden="true" /> {level.hint}
        </span>
      )}
      <div className="winner-banner__actions winner-banner__actions--campaign">
        <button type="button" className="nb-button winner-banner__button" onClick={map}>
          Map
        </button>
        {won ? (
          <>
            <button type="button" className="nb-button winner-banner__button" onClick={retry}>
              Play again
            </button>
            {result.nextLevelId !== null && (
              <button type="button" className="nb-button nb-button--go winner-banner__button" onClick={next}>
                Next level
              </button>
            )}
          </>
        ) : (
          <button type="button" className="nb-button nb-button--go winner-banner__button" onClick={retry}>
            Try again
          </button>
        )}
      </div>
    </>
  );
}
