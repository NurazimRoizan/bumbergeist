import { CaretDown } from '@phosphor-icons/react';
import { OPPONENT_PRESETS } from '../core';
import { selectOpponentId } from '../store/selectors';
import { useGameStore } from '../store/useGameStore';

interface LevelButtonProps {
  /** Opens the Levels sheet. */
  onOpen: () => void;
}

/** The current level (or the sandbox) as one big button; tapping it opens the Levels sheet. */
export function LevelButton({ onOpen }: LevelButtonProps) {
  const opponentId = useGameStore(selectOpponentId);
  const preset = OPPONENT_PRESETS.find((p) => `L${p.level}` === opponentId);

  return (
    <button type="button" className="nb-button level-button" aria-haspopup="dialog" onClick={onOpen}>
      {preset === undefined ? (
        <span className="level-button__name">Custom Sandbox</span>
      ) : (
        <span className="level-button__text">
          <span className="level-button__level">Level {preset.level}</span>
          <span className="level-button__name">{preset.name}</span>
        </span>
      )}
      <CaretDown size={20} weight="bold" aria-hidden="true" />
    </button>
  );
}
