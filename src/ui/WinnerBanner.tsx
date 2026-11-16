import { Alarm, BoxingGlove, Handshake, Trophy } from '@phosphor-icons/react';
import { nextLevelId } from '../store/beltModel';
import { selectFinishReason, selectOpponentId, selectPlayback, selectWinner } from '../store/selectors';
import { useGameStore } from '../store/useGameStore';
import { useSpeciesName } from './theme/useSpeciesName';

/** Shown over the board when a match ends, with what to do next. */
export function WinnerBanner() {
  const playback = useGameStore(selectPlayback);
  const winner = useGameStore(selectWinner);
  const reason = useGameStore(selectFinishReason);
  const opponentId = useGameStore(selectOpponentId);
  const reset = useGameStore((s) => s.reset);
  const selectOpponent = useGameStore((s) => s.selectOpponent);
  const winnerName = useSpeciesName(winner === 'ENEMY' ? 'ENEMY' : 'PLAYER');

  if (playback !== 'finished' || winner === null) return null;

  const isDraw = winner === 'DRAW';
  // Only a win moves you on, and only to a real next level (not after the last one or in the sandbox).
  const next = winner === 'PLAYER' ? nextLevelId(opponentId) : null;

  return (
    <div className="winner-banner">
      <div role="status" aria-live="polite" className="winner-banner__message">
        <span className="winner-banner__icon" aria-hidden="true">
          {isDraw ? <Handshake size={56} weight="bold" /> : <Trophy size={56} weight="bold" />}
        </span>
        <span className="winner-banner__name">{isDraw ? "It's a tie!" : `${winnerName} win!`}</span>
        <span className="winner-banner__reason">
          {reason === 'KNOCKOUT' ? (
            <>
              <BoxingGlove size={20} weight="bold" aria-hidden="true" /> Knockout!
            </>
          ) : (
            <>
              <Alarm size={20} weight="bold" aria-hidden="true" /> Time's up!
            </>
          )}
        </span>
      </div>
      <div className="winner-banner__actions">
        <button type="button" className="nb-button winner-banner__button" onClick={reset}>
          Play again
        </button>
        {next !== null && (
          <button
            type="button"
            className="nb-button nb-button--go winner-banner__button"
            onClick={() => selectOpponent(next)}
          >
            Next level
          </button>
        )}
      </div>
    </div>
  );
}
