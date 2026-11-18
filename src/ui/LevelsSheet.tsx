import { Check } from '@phosphor-icons/react';
import { getPresetBelt, OPPONENT_PRESETS } from '../core';
import { selectOpponentId } from '../store/selectors';
import { getAudio } from '../audio';
import { useGameStore } from '../store/useGameStore';
import type { OpponentId } from '../store/useGameStore';
import { BottomSheet } from './BottomSheet';
import { levelDescription, levelName } from './levelCopy';

interface LevelsSheetProps {
  open: boolean;
  onClose: () => void;
  /** Called after a level (or the sandbox) was picked and the sheet asked to close; the home screen uses it to go to the game. */
  onChosen?: () => void;
}

/** Pick an opponent, in the shared bottom sheet (a native dialog; see `BottomSheet`). */
export function LevelsSheet({ open, onClose, onChosen }: LevelsSheetProps) {
  const opponentId = useGameStore(selectOpponentId);
  const selectOpponent = useGameStore((s) => s.selectOpponent);

  const choose = (id: OpponentId): void => {
    selectOpponent(id);
    getAudio().play('playStart'); // level start; after the change, which cancels pending sounds
    onClose();
    onChosen?.();
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Pick an opponent">      <ul className="levels-sheet__list">
        {OPPONENT_PRESETS.map((preset) => {
          const id = `L${preset.level}` as OpponentId;
          const current = opponentId === id;
          return (
            <li key={id}>
              <button
                type="button"
                className={`nb-button level-card${current ? ' level-card--current' : ''}`}
                aria-pressed={current}
                aria-label={`Level ${preset.level}: ${levelName(preset.id)}. ${levelDescription(preset.id)}${current ? ' Current level.' : ''}`}
                onClick={() => choose(id)}
              >
                <span className="level-card__top" aria-hidden="true">
                  <span className="level-card__level">Level {preset.level}</span>
                  {current && <Check size={22} weight="bold" />}
                </span>
                <span className="level-card__name" aria-hidden="true">
                  {levelName(preset.id)}
                </span>
                <span className="level-card__text" aria-hidden="true">
                  {levelDescription(preset.id)}
                </span>
                <span className="level-card__belt" aria-hidden="true">
                  {getPresetBelt(preset).map((sticker, i) => (
                    <span key={i}>{sticker.emoji}</span>
                  ))}
                </span>
              </button>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            className={`nb-button level-card level-card--sandbox${opponentId === 'CUSTOM' ? ' level-card--current' : ''}`}
            aria-pressed={opponentId === 'CUSTOM'}
            aria-label={`Custom Sandbox. Build both sides yourself.${opponentId === 'CUSTOM' ? ' Current level.' : ''}`}
            onClick={() => choose('CUSTOM')}
          >
            <span className="level-card__top" aria-hidden="true">
              <span className="level-card__level">Sandbox</span>
              {opponentId === 'CUSTOM' && <Check size={22} weight="bold" />}
            </span>
            <span className="level-card__name" aria-hidden="true">
              Custom Sandbox
            </span>
            <span className="level-card__text" aria-hidden="true">
              Build both sides yourself!
            </span>
          </button>
        </li>
      </ul>
    </BottomSheet>
  );
}
