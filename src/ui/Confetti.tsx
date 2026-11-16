import { animate } from 'animejs';
import type { JSAnimation } from 'animejs';
import { useEffect, useRef } from 'react';
import { useGameStore } from '../store/useGameStore';
import type { GameStore } from '../store/useGameStore';
import { planConfetti } from './confettiPlan';

const PIECE_COUNT = 70;

/** True while the player's species has won and the match is over. */
const playerHasWon = (s: GameStore): boolean =>
  s.playback === 'finished' && s.sim.winner === 'PLAYER';

/**
 * A short confetti burst over the arena when the player wins. Pieces are plain
 * DOM elements created and animated imperatively, so no React state holds any
 * piece data. Anything that ends the finished state (reset, opponent or belt
 * change) or unmounts the component cancels and removes every piece.
 */
export function Confetti() {
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    let animations: JSAnimation[] = [];

    const clear = (): void => {
      for (const animation of animations) animation.cancel();
      animations = [];
      overlay.replaceChildren();
    };

    const burst = (): void => {
      clear();
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const width = overlay.clientWidth;
      const height = overlay.clientHeight;
      for (const piece of planConfetti(PIECE_COUNT, Math.random)) {
        const element = document.createElement('span');
        element.className = 'confetti__piece';
        element.style.left = `${piece.x * width}px`;
        element.style.width = `${piece.size}px`;
        element.style.height = `${piece.size * 0.6}px`;
        element.style.backgroundColor = piece.color;
        element.style.opacity = '0';
        overlay.appendChild(element);
        animations.push(
          animate(element, {
            translateX: [0, piece.drift],
            translateY: [-20, piece.fall * height],
            rotate: [0, piece.rotation],
            opacity: [{ to: 1, duration: 80 }, { to: 1 }, { to: 0, duration: piece.duration * 0.25 }],
            delay: piece.delay,
            duration: piece.duration,
            ease: 'inQuad',
          }),
        );
      }
    };

    const unsubscribe = useGameStore.subscribe(playerHasWon, (won) => {
      if (won) burst();
      else clear();
    });
    // The store may already be in the finished state when this mounts.
    if (playerHasWon(useGameStore.getState())) burst();

    return () => {
      unsubscribe();
      clear();
    };
  }, []);

  return <div ref={overlayRef} className="confetti" aria-hidden="true" />;
}
