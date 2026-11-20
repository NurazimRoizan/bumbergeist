import { Alarm, BoxingGlove, Handshake } from '@phosphor-icons/react';
import { nextLevelId } from '../store/beltModel';
import { selectFinishReason, selectOpponentId, selectPlayback, selectWinner } from '../store/selectors';
import { useThemeStore } from '../store/themeStore';
import { getAudio } from '../audio';
import { useGameStore } from '../store/useGameStore';
import { WinnerArt } from './banner/WinnerArt';
import { CampaignResult } from './campaign/CampaignResult';
import { useCampaignStore } from '../campaign/campaignRuntime';
import { useSpeciesName } from './theme/useSpeciesName';

/** Shown over the board when a match ends, with what to do next. */
export function WinnerBanner() {
  const playback = useGameStore(selectPlayback);
  const winner = useGameStore(selectWinner);
  const reason = useGameStore(selectFinishReason);
  const opponentId = useGameStore(selectOpponentId);
  const reset = useGameStore((s) => s.reset);
  const selectOpponent = useGameStore((s) => s.selectOpponent);
  const themeId = useThemeStore((s) => s.themeId);
  const winnerName = useSpeciesName(winner === 'ENEMY' ? 'ENEMY' : 'PLAYER');
  const matchId = useGameStore((s) => s.matchId);
  // A campaign level's result, once the campaign store has recorded this very match.
  const campaignResult = useCampaignStore((s) => (opponentId === 'CAMPAIGN' && s.lastResult?.matchId === matchId ? s.lastResult : null));

  if (playback !== 'finished' || winner === null) return null;

  const isDraw = winner === 'DRAW';
  // Only a win moves you on, and only to a real next level (not after the last one or in the sandbox).
  const next = winner === 'PLAYER' ? nextLevelId(opponentId) : null;

  return (
    <div className={`winner-banner${campaignResult !== null ? ' winner-banner--campaign' : ''}`}>
      <div role="status" aria-live="polite" className="winner-banner__message">
        {isDraw || winner === null ? (
          <span className="winner-banner__icon" aria-hidden="true">
            <Handshake size={56} weight="bold" />
          </span>
        ) : (
          <WinnerArt themeId={themeId} species={winner} />
        )}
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
      {campaignResult !== null ? (
        <CampaignResult result={campaignResult} />
      ) : (
      <div className="winner-banner__actions">
        <button
          type="button"
          className="nb-button winner-banner__button"
          onClick={() => {
            reset();
            getAudio().play('uiTap');
          }}
        >
          Play again
        </button>
        {next !== null && (
          <button
            type="button"
            className="nb-button nb-button--go winner-banner__button"
            onClick={() => {
              selectOpponent(next);
              getAudio().play('playStart'); // level start
            }}
          >
            Next level
          </button>
        )}
      </div>
      )}
    </div>
  );
}
