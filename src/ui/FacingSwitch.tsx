import { DIRECTIONS, type SpeciesId, type StartFacing } from '../core';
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

/** The next facing in the cycle UP, RIGHT, DOWN, LEFT, UP... */
const nextFacing = (facing: StartFacing): StartFacing =>
  DIRECTIONS[(DIRECTIONS.indexOf(facing) + 1) % DIRECTIONS.length] ?? 'LEFT';

/**
 * Chooses which way the Critter's head points when the match starts. One compact
 * button that cycles through the four facings, because the dock is tight.
 */
export function FacingSwitch({ species, onChange, disabled }: FacingSwitchProps) {
  const facing = useGameStore(SELECTORS[species]);
  const next = nextFacing(facing);
  return (
    <button
      type="button"
      className={`nb-button facing-switch${facing !== 'LEFT' ? ' facing-switch--turned' : ''}`}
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
