import { ArrowCounterClockwise, Lock, Pause, PersonSimpleRun, PersonSimpleWalk, Play, Rabbit, SkipForward } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { getAudio } from '../audio';
import { selectPlayback, selectSpeed } from '../store/selectors';
import { useGameStore } from '../store/useGameStore';
import type { Speed } from '../store/useGameStore';
import { speedButtonView } from './speedButtonView';

/** Walk, run, rabbit: the three speeds read at a glance without numbers. */
const SPEED_ICON: Readonly<Record<Speed, ReactNode>> = {
  1: <PersonSimpleWalk size={30} weight="bold" />,
  2: <PersonSimpleRun size={30} weight="bold" />,
  4: <Rabbit size={30} weight="bold" />,
};

interface ControlButtonProps {
  icon: ReactNode;
  label: string;
  ariaLabel: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  /** The `data-tour` name the tutorial can spotlight (no behavior). */
  tour?: string;
}

function ControlButton({ icon, label, ariaLabel, onClick, disabled = false, className = '', tour }: ControlButtonProps) {
  return (
    <button
      type="button"
      className={`nb-button ${className}`.trim()}
      aria-label={ariaLabel}
      onClick={onClick}
      disabled={disabled}
      data-tour={tour}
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

/**
 * Playback controls. Play is the biggest and the closest to the thumb; Reset sits apart from it
 * and looks quieter so it is not hit by accident.
 */
export function Controls() {
  const playback = useGameStore(selectPlayback);
  const speed = useGameStore(selectSpeed);
  const maxSpeed = useGameStore((s) => s.maxSpeed);
  const togglePlay = useGameStore((s) => s.togglePlay);
  const step = useGameStore((s) => s.step);
  const cycleSpeed = useGameStore((s) => s.cycleSpeed);
  const reset = useGameStore((s) => s.reset);

  const isPlaying = playback === 'playing';
  const isFinished = playback === 'finished';

  const onPlayPause = (): void => {
    const wasPlaying = useGameStore.getState().playback === 'playing';
    togglePlay();
    getAudio().play(wasPlaying ? 'pause' : 'playStart');
  };
  const onSpeed = (): void => {
    if (maxSpeed === 1) return; // locked: the button only tells what unlocks it
    cycleSpeed();
    getAudio().play('uiTap');
  };
  const onReset = (): void => {
    reset(); // cancels pending sounds, so the tap comes after
    getAudio().play('uiTap');
  };
  const onStep = (): void => {
    step(); // the step's own effect sound comes through the wiring
    getAudio().play('uiTap');
  };

  const speedView = speedButtonView(speed, maxSpeed);

  return (
    <div className="controls" role="group" aria-label="Playback controls" data-keep-clear="">
      <ControlButton
        className={`nb-button--go${playback === 'idle' ? ' nb-button--go-ready' : ''}`}
        icon={isPlaying ? <Pause size={36} weight="bold" /> : <Play size={36} weight="bold" />}
        label={isPlaying ? 'Pause' : 'Play'}
        ariaLabel={isPlaying ? 'Pause' : 'Play'}
        onClick={onPlayPause}
        disabled={isFinished}
        tour="play"
      />
      <ControlButton
        icon={<SkipForward size={30} weight="bold" />}
        label="Step"
        ariaLabel="Step one action"
        onClick={onStep}
        disabled={isPlaying || isFinished}
      />
      <ControlButton
        icon={speedView.locked ? <Lock size={30} weight="bold" /> : SPEED_ICON[speed]}
        label={speedView.label}
        ariaLabel={speedView.ariaLabel}
        onClick={onSpeed}
      />
      <ControlButton
        className="nb-button--quiet"
        icon={<ArrowCounterClockwise size={26} weight="bold" />}
        label="Reset"
        ariaLabel="Reset"
        onClick={onReset}
      />
    </div>
  );
}

