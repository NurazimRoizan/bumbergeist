import { selectPatienceOf } from '../store/selectors';
import { useGameStore } from '../store/useGameStore';
import { MAX_PEEK_PATIENCE, MIN_PEEK_PATIENCE } from '../core';
import type { SpeciesId } from '../core';
import { SPECIES_NAMES } from './tokens';

const SELECTORS = { PLAYER: selectPatienceOf('PLAYER'), ENEMY: selectPatienceOf('ENEMY') } as const;

interface PatienceStepperProps {
  /** Whose Peek patience this edits. */
  species: SpeciesId;
  onChange: (misses: number) => void;
  disabled: boolean;
}

/**
 * Sandbox control: how many Peek misses in a row a species puts up with before its
 * belt moves on (for example to a Chase Hop). Fewer means a hasty searcher.
 */
export function PatienceStepper({ species, onChange, disabled }: PatienceStepperProps) {
  const misses = useGameStore(SELECTORS[species]);
  const name = SPECIES_NAMES[species];
  return (
    <div className="patience" role="group" aria-label={`${name} Peek patience`}>
      <button
        type="button"
        className="nb-button patience__button"
        aria-label={`${name} give up sooner. Now ${misses} misses`}
        disabled={disabled || misses <= MIN_PEEK_PATIENCE}
        onClick={() => onChange(misses - 1)}
      >
        <span aria-hidden="true">{'\u2212'}</span>
      </button>
      <span className="patience__value" role="status" aria-label={`${misses} misses before giving up`}>
        <span aria-hidden="true">{'\u{1F50E}'}</span>
        <strong aria-hidden="true">{misses}</strong>
      </span>
      <button
        type="button"
        className="nb-button patience__button"
        aria-label={`${name} search longer. Now ${misses} misses`}
        disabled={disabled || misses >= MAX_PEEK_PATIENCE}
        onClick={() => onChange(misses + 1)}
      >
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}