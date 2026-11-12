import type { SpeciesId } from '../core';
import { selectBeltLengthOf } from '../store/selectors';
import { useGameStore } from '../store/useGameStore';
import { SPECIES_NAMES } from './tokens';

const selectLengths = {
  PLAYER: selectBeltLengthOf('PLAYER'),
  ENEMY: selectBeltLengthOf('ENEMY'),
} as const;

const SPECIES: readonly SpeciesId[] = ['PLAYER', 'ENEMY'];

interface SpeciesSwitchProps {
  target: SpeciesId;
  onChange: (species: SpeciesId) => void;
  disabled: boolean;
}

function SwitchButton({
  species,
  pressed,
  onChange,
  disabled,
}: {
  species: SpeciesId;
  pressed: boolean;
  onChange: (species: SpeciesId) => void;
  disabled: boolean;
}) {
  const length = useGameStore(selectLengths[species]);
  const name = SPECIES_NAMES[species];
  const tiles = `${length} ${length === 1 ? 'Tile' : 'Tiles'}`;
  return (
    <button
      type="button"
      className={`nb-button species-switch__button species-switch__button--${species === 'PLAYER' ? 'player' : 'enemy'}${pressed ? ' species-switch__button--on' : ''}`}
      aria-pressed={pressed}
      aria-label={`Edit ${name}. Critter Size: ${tiles}`}
      disabled={disabled}
      onClick={() => onChange(species)}
    >
      <span className="species-switch__name" aria-hidden="true">
        {name}
      </span>
      <span className="species-switch__size" aria-hidden="true">
        {tiles}
      </span>
    </button>
  );
}

/** Chooses whose belt the editor changes. Only shown in Custom Sandbox. */
export function SpeciesSwitch({ target, onChange, disabled }: SpeciesSwitchProps) {
  return (
    <div className="species-switch" role="group" aria-label="Whose stickers to edit">
      {SPECIES.map((species) => (
        <SwitchButton
          key={species}
          species={species}
          pressed={species === target}
          onChange={onChange}
          disabled={disabled}
        />
      ))}
    </div>
  );
}
