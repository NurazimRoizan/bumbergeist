import type { SpeciesId, StartFacing } from '../core';
import { selectFacingOf } from '../store/selectors';
import { useGameStore } from '../store/useGameStore';
import { DIRECTION_WORD, FACING_ARROW } from './directions';
import { SPECIES_NAMES } from './tokens';

const SELECTORS = { PLAYER: selectFacingOf('PLAYER'), ENEMY: selectFacingOf('ENEMY') } as const;

interface FacingSwitchProps {
  /** Whose start facing this edits. */
  species: SpeciesId;
  onChange: (facing: StartFacing) => void;
  disabled: boolean;
}

/**
 * Chooses which way the Critter's head points when the match starts: left (lying
 * flat) or down (standing). One compact switch button, because the dock is tight.
 */
export function FacingSwitch({ species, onChange, disabled }: FacingSwitchProps) {
  const facing = useGameStore(SELECTORS[species]);
  const isDown = facing === 'DOWN';
  const next: StartFacing = isDown ? 'LEFT' : 'DOWN';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDown}
      className={`nb-button facing-switch${isDown ? ' facing-switch--down' : ''}`}
      aria-label={`${SPECIES_NAMES[species]} start facing ${DIRECTION_WORD[facing]}. Press to face ${DIRECTION_WORD[next]}`}
      disabled={disabled}
      onClick={() => onChange(next)}
    >
      <span className="facing-switch__arrow" aria-hidden="true">
        {FACING_ARROW[facing]}
      </span>
      <span className="facing-switch__label" aria-hidden="true">
        Start
      </span>
    </button>
  );
}
