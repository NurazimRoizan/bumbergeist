import { Alarm, BoxingGlove, Handshake, Trophy } from '@phosphor-icons/react';
import { selectFinishReason, selectPlayback, selectWinner } from '../store/selectors';
import { useGameStore } from '../store/useGameStore';
import { SPECIES_NAMES } from './tokens';

export function WinnerBanner() {
  const playback = useGameStore(selectPlayback);
  const winner = useGameStore(selectWinner);
  const reason = useGameStore(selectFinishReason);

  if (playback !== 'finished' || winner === null) return null;

  const isDraw = winner === 'DRAW';
  return (
    <div className="winner-banner" role="status" aria-live="polite">
      <span className="winner-banner__icon" aria-hidden="true">
        {isDraw ? <Handshake size={56} weight="bold" /> : <Trophy size={56} weight="bold" />}
      </span>
      <span className="winner-banner__name">{isDraw ? "It's a tie!" : `${SPECIES_NAMES[winner]} win!`}</span>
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
  );
}
