import { Check, X } from '@phosphor-icons/react';
import { useEffect, useRef } from 'react';
import { getPresetBelt, OPPONENT_PRESETS } from '../core';
import { selectOpponentId } from '../store/selectors';
import { getAudio } from '../audio';
import { useGameStore } from '../store/useGameStore';
import type { OpponentId } from '../store/useGameStore';
import { levelDescription, levelName } from './levelCopy';

interface LevelsSheetProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Pick an opponent. A native `<dialog>` opened with `showModal()`: the browser gives us the focus
 * trap, Escape to close and the backdrop. It is a bottom sheet in portrait and a card in landscape.
 */
export function LevelsSheet({ open, onClose }: LevelsSheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const opponentId = useGameStore(selectOpponentId);
  const selectOpponent = useGameStore((s) => s.selectOpponent);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const choose = (id: OpponentId): void => {
    selectOpponent(id);
    getAudio().play('playStart'); // level start; after the change, which cancels pending sounds
    onClose();
  };

  return (
    <dialog
      ref={ref}
      className="levels-sheet"
      aria-labelledby="levels-title"
      onClose={onClose}
      onClick={(event) => {
        // A click on the dialog element itself (not its content) is a click on the backdrop.
        if (event.target === ref.current) onClose();
      }}
    >
      <div className="levels-sheet__header">
        <h2 id="levels-title" className="levels-sheet__title">
          Pick an opponent
        </h2>
        <button type="button" className="nb-button icon-button" aria-label="Close" onClick={onClose}>
          <X size={26} weight="bold" aria-hidden="true" />
        </button>
      </div>

      <ul className="levels-sheet__list">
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
    </dialog>
  );
}
