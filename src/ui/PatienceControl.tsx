import { Minus, Plus } from '@phosphor-icons/react';
import { MAX_PEEK_PATIENCE, MIN_PEEK_PATIENCE } from '../core';
import { selectPatienceOf } from '../store/selectors';
import { useGameStore } from '../store/useGameStore';
import { useSpeciesName } from './theme/useSpeciesName';

const PLAYER_PATIENCE = selectPatienceOf('PLAYER');

interface PatienceStepperProps {
  /** The patience now (1 to 16). */
  misses: number;
  /** Who it is for, used in the accessible names ("Ghost"). */
  name: string;
  onChange: (misses: number) => void;
}

/**
 * The look of the control, with no store: minus, the `misses/patience` number the slots show, plus. The buttons use
 * aria-disabled (not `disabled`) at the ends, like the sandbox panel, so they stay focusable and say why.
 */
export function PatienceStepper({ misses, name, onChange }: PatienceStepperProps) {
  return (
    <div className="sandbox__stepper patience" role="group" aria-label={`${name} patience`}>
      <button
        type="button"
        className="nb-button icon-button"
        aria-label={`${name} give up sooner. Now ${misses} misses`}
        aria-disabled={misses <= MIN_PEEK_PATIENCE}
        onClick={() => {
          if (misses > MIN_PEEK_PATIENCE) onChange(misses - 1);
        }}
      >
        <Minus size={24} weight="bold" aria-hidden="true" />
      </button>
      {/* The same "misses/patience" as a slot, with no misses yet: the middle number is the player's choice. */}
      <span className="sandbox__label patience__value" role="img" aria-label={`Gives up after ${misses} ${misses === 1 ? 'miss' : 'misses'}`}>
        <span aria-hidden="true">{'\u{1F50E}'} 0/{misses}</span>
      </span>
      <button
        type="button"
        className="nb-button icon-button"
        aria-label={`${name} search longer. Now ${misses} misses`}
        aria-disabled={misses >= MAX_PEEK_PATIENCE}
        onClick={() => {
          if (misses < MAX_PEEK_PATIENCE) onChange(misses + 1);
        }}
      >
        <Plus size={24} weight="bold" aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * The player's patience next to the belt on the campaign and daily screens (peek-from-head requirement 3). The sandbox
 * has its own steppers in the sandbox panel and tutorial lessons keep a fixed patience, so the Dock shows this
 * only for levels and puzzles. `onChange` goes through the Dock's undo flow.
 */
export function PatienceControl({ onChange }: { onChange: (misses: number) => void }) {
  const misses = useGameStore(PLAYER_PATIENCE);
  const name = useSpeciesName('PLAYER');
  return <PatienceStepper misses={misses} name={name} onChange={onChange} />;
}
