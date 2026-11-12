import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';

interface RestartWarningProps {
  onRestart: () => void;
  onKeepPlaying: () => void;
}

/** Inline confirmation shown before a belt edit restarts a running match. */
export function RestartWarning({ onRestart, onKeepPlaying }: RestartWarningProps) {
  const restartRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    restartRef.current?.focus();
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') onKeepPlaying();
  };

  return (
    <div
      className="restart-warning"
      role="alertdialog"
      aria-labelledby="restart-warning-title"
      onKeyDown={onKeyDown}
    >
      <span id="restart-warning-title" className="restart-warning__text">
        This restarts the match!
      </span>
      <button ref={restartRef} type="button" className="nb-button restart-warning__button" onClick={onRestart}>
        Restart
      </button>
      <button type="button" className="nb-button restart-warning__button" onClick={onKeepPlaying}>
        Keep playing
      </button>
    </div>
  );
}
