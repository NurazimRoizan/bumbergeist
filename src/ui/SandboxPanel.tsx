import { Gear, Minus, Plus } from '@phosphor-icons/react';
import { useState } from 'react';
import { MAX_PEEK_PATIENCE, MIN_PEEK_PATIENCE } from '../core';
import type { SpeciesId, StartFacing } from '../core';
import { selectBeltLengthOf, selectFacingOf, selectPatienceOf } from '../store/selectors';
import { useGameStore } from '../store/useGameStore';
import { BottomSheet } from './BottomSheet';
import { DirectionPad } from './DirectionPad';
import { usePhoneLayout } from './phone/usePhoneLayout';
import { useSpeciesName } from './theme/useSpeciesName';

const SPECIES: readonly SpeciesId[] = ['PLAYER', 'ENEMY'];
const LENGTHS = { PLAYER: selectBeltLengthOf('PLAYER'), ENEMY: selectBeltLengthOf('ENEMY') } as const;
const FACINGS = { PLAYER: selectFacingOf('PLAYER'), ENEMY: selectFacingOf('ENEMY') } as const;
const PATIENCES = { PLAYER: selectPatienceOf('PLAYER'), ENEMY: selectPatienceOf('ENEMY') } as const;

interface SandboxPanelProps {
  /** Whose stickers and settings are being edited. */
  target: SpeciesId;
  onTarget: (species: SpeciesId) => void;
  onFacing: (facing: StartFacing) => void;
  onPatience: (misses: number) => void;
}

function SpeciesTab({
  species,
  active,
  onSelect,
}: {
  species: SpeciesId;
  active: boolean;
  onSelect: (species: SpeciesId) => void;
}) {
  const length = useGameStore(LENGTHS[species]);
  const name = useSpeciesName(species);
  const tiles = `${length} ${length === 1 ? 'tile' : 'tiles'}`;
  return (
    <button
      type="button"
      className={`nb-button sandbox__tab sandbox__tab--${species === 'PLAYER' ? 'player' : 'enemy'}${active ? ' sandbox__tab--on' : ''}`}
      aria-pressed={active}
      aria-label={`Edit ${name}. Critter size: ${tiles}`}
      onClick={() => onSelect(species)}
    >
      <span className="sandbox__tab-name" aria-hidden="true">
        {active ? '✓ ' : ''}
        {name}
      </span>
      <span className="sandbox__tab-size" aria-hidden="true">
        {tiles}
      </span>
    </button>
  );
}

/**
 * Everything that only exists in the Custom Sandbox, in one labelled box: whose Critter to edit,
 * which way it faces at the start, and how many Peek misses it puts up with.
 * (Where it starts is chosen by tapping a tile on the board.)
 */
export function SandboxPanel({ target, onTarget, onFacing, onPatience }: SandboxPanelProps) {
  const facing = useGameStore(FACINGS[target]);
  const misses = useGameStore(PATIENCES[target]);
  const name = useSpeciesName(target);

  const phone = usePhoneLayout();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const tabs = (
    <div className="sandbox__tabs" role="group" aria-label="Whose stickers to edit">
      {SPECIES.map((species) => (
        <SpeciesTab key={species} species={species} active={species === target} onSelect={onTarget} />
      ))}
    </div>
  );

  const settings = (
    <>
      <div className="sandbox__row">
        <span className="sandbox__label" id="sandbox-facing-label">
          Start facing
        </span>
        <DirectionPad
          value={facing}
          onChange={onFacing}
          label={`${name} start facing`}
          verb="Start facing"
          layout="row"
        />
      </div>

      <div className="sandbox__row">
        <span className="sandbox__label" id="sandbox-patience-label">
          <span aria-hidden="true">{'\u{1F50E}'} </span>
          Gives up after {misses} {misses === 1 ? 'miss' : 'misses'}
        </span>
        <div className="sandbox__stepper" role="group" aria-labelledby="sandbox-patience-label">
          <button
            type="button"
            className="nb-button icon-button"
            aria-label={`${name} give up sooner. Now ${misses} misses`}
            aria-disabled={misses <= MIN_PEEK_PATIENCE}
            onClick={() => {
              if (misses > MIN_PEEK_PATIENCE) onPatience(misses - 1);
            }}
          >
            <Minus size={24} weight="bold" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="nb-button icon-button"
            aria-label={`${name} search longer. Now ${misses} misses`}
            aria-disabled={misses >= MAX_PEEK_PATIENCE}
            onClick={() => {
              if (misses < MAX_PEEK_PATIENCE) onPatience(misses + 1);
            }}
          >
            <Plus size={24} weight="bold" aria-hidden="true" />
          </button>
        </div>
      </div>
    </>
  );

  // Phones: a slim tab bar with a gear; the settings rise from the bottom as a sheet (decisions D38 and D40).
  if (phone) {
    return (
      <section className="sandbox sandbox--phone" aria-label="Sandbox settings" data-keep-clear="">
        {tabs}
        <button
          type="button"
          className="nb-button sandbox__gear"
          aria-label={`${name} settings`}
          aria-haspopup="dialog"
          onClick={() => setSettingsOpen(true)}
        >
          <Gear size={26} weight="bold" aria-hidden="true" />
        </button>
        <BottomSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} title={`${name} settings`}>
          <div className="sandbox__sheet-body">{settings}</div>
        </BottomSheet>
      </section>
    );
  }

  return (
    <section className="sandbox" aria-label="Sandbox settings" data-keep-clear="">
      {tabs}
      {settings}
    </section>
  );
}
