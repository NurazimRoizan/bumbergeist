import { ArrowCounterClockwise, Lightning, Pause, Play, SkipForward } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { selectPlayback, selectSpeed } from '../store/selectors';
import { useGameStore } from '../store/useGameStore';

interface ControlButtonProps {
  icon: ReactNode;
  label: string;
  ariaLabel: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}

function ControlButton({ icon, label, ariaLabel, onClick, disabled = false, className = '' }: ControlButtonProps) {
  return (
    <button
      type="button"
      className={`nb-button ${className}`.trim()}
      aria-label={ariaLabel}
      onClick={onClick}
      disabled={disabled}
    >
      <span className="nb-button__icon" aria-hidden="true">
        {icon}
      </span>
      <span className="nb-button__label" aria-hidden="true">
        {label}
      </span>
    </button>
  );
}

export function Controls() {
  const playback = useGameStore(selectPlayback);
  const speed = useGameStore(selectSpeed);
  const togglePlay = useGameStore((s) => s.togglePlay);
  const step = useGameStore((s) => s.step);
  const cycleSpeed = useGameStore((s) => s.cycleSpeed);
  const reset = useGameStore((s) => s.reset);

  const isPlaying = playback === 'playing';
  const isFinished = playback === 'finished';

  return (
    <div className="controls" role="group" aria-label="Playback controls">
      <ControlButton
        className="nb-button--go"
        icon={isPlaying ? <Pause size={36} weight="bold" /> : <Play size={36} weight="bold" />}
        label={isPlaying ? 'Pause' : 'Play'}
        ariaLabel={isPlaying ? 'Pause' : 'Play'}
        onClick={togglePlay}
        disabled={isFinished}
      />
      <ControlButton
        icon={<SkipForward size={32} weight="bold" />}
        label="Step"
        ariaLabel="Step one action"
        onClick={step}
        disabled={isPlaying || isFinished}
      />
      <ControlButton
        icon={<Lightning size={32} weight="bold" />}
        label={`${speed}x`}
        ariaLabel={`Change speed, currently ${speed}x`}
        onClick={cycleSpeed}
      />
      <ControlButton
        icon={<ArrowCounterClockwise size={32} weight="bold" />}
        label="Reset"
        ariaLabel="Reset"
        onClick={reset}
      />
    </div>
  );
}
