import { Alarm, BoxingGlove, Handshake } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { selectFinishReason, selectOpponentId, selectPlayback, selectWinner } from '../store/selectors';
import { useThemeStore } from '../store/themeStore';
import { getAudio } from '../audio';
import { useGameStore } from '../store/useGameStore';
import { WinnerArt } from './banner/WinnerArt';
import { CampaignResult } from './campaign/CampaignResult';
import { DailyResult } from './daily/DailyResult';
import { useDailyStore } from '../daily/dailyRuntime';
import { useCampaignStore } from '../campaign/campaignRuntime';
import { useSpeciesName } from './theme/useSpeciesName';

/** How long the banner waits after the match ends, so the last hit (the hammer) can be seen first. */
export const BANNER_DELAY_MS = 1400;

/** Shown over the board when a match ends, with what to do next. */
export function WinnerBanner() {
  const playback = useGameStore(selectPlayback);
  const winner = useGameStore(selectWinner);
  const reason = useGameStore(selectFinishReason);
  const opponentId = useGameStore(selectOpponentId);
  const reset = useGameStore((s) => s.reset);
  const themeId = useThemeStore((s) => s.themeId);
  const winnerName = useSpeciesName(winner === 'ENEMY' ? 'ENEMY' : 'PLAYER');
  const matchId = useGameStore((s) => s.matchId);
  const skippedFrom = useGameStore((s) => s.skippedFrom);
  // A campaign level's result, once the campaign store has recorded this very match.
  const campaignResult = useCampaignStore((s) => (opponentId === 'CAMPAIGN' && s.lastResult?.matchId === matchId ? s.lastResult : null));

  // Today's puzzle's result, once the daily store has recorded this very match.
  const dailyResult = useDailyStore((s) => (opponentId === 'DAILY' && s.lastResult?.matchId === matchId ? s.lastResult : null));

  const finished = playback === 'finished' && winner !== null;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!finished) {
      setReady(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setReady(true), BANNER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [finished, matchId]);

  if (!finished || !ready) return null;

  const isDraw = winner === 'DRAW';

  return (
    <div className={`winner-banner${campaignResult !== null || dailyResult !== null ? ' winner-banner--campaign' : ''}`}>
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
        {skippedFrom !== null && (
          <span className="winner-banner__skipped">Nothing could change after round {skippedFrom}, so we skipped to the end!</span>
        )}
      </div>
      {campaignResult !== null ? (
        <CampaignResult result={campaignResult} />
      ) : dailyResult !== null ? (
        <DailyResult result={dailyResult} />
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
        </div>
      )}
    </div>
  );
}
