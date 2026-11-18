import { selectMaxRounds, selectRound } from '../store/selectors';
import { useGameStore } from '../store/useGameStore';

/** "Round N / M" with a thin progress bar under it. The phone layout drops the word "Round" (the full text stays as the accessible name). */
export function RoundProgress() {
  const round = useGameStore(selectRound);
  const maxRounds = useGameStore(selectMaxRounds);
  const percent = maxRounds === 0 ? 0 : Math.min(100, (round / maxRounds) * 100);

  return (
    <div
      className="round"
      role="progressbar"
      aria-label={`Round ${round} of ${maxRounds}`}
      aria-valuemin={0}
      aria-valuemax={maxRounds}
      aria-valuenow={round}
    >
      <span className="round__text" aria-hidden="true">
        <span className="round__word">Round </span>
        {round} / {maxRounds}
      </span>
      <span className="round__bar" aria-hidden="true">
        <span className="round__fill" style={{ width: `${percent}%` }} />
      </span>
    </div>
  );
}
