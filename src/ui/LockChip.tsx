import { Crosshair, Eye } from '@phosphor-icons/react';
import { selectLockHolder } from '../store/selectors';
import { useGameStore } from '../store/useGameStore';
import { useSpeciesName } from './theme/useSpeciesName';

/** Says in words who has spotted a target. Icon, words and color together, never color alone. */
export function LockChip() {
  const lockHolder = useGameStore(selectLockHolder);
  const spotted = lockHolder !== 'NONE';
  const holderName = useSpeciesName(lockHolder === 'ENEMY' ? 'ENEMY' : 'PLAYER');
  const text = spotted ? `${holderName} spotted a target!` : 'No target spotted yet';

  return (
    <div
      data-tour="lock-chip"
      className={`lock-chip${lockHolder === 'PLAYER' ? ' lock-chip--player' : ''}${lockHolder === 'ENEMY' ? ' lock-chip--enemy' : ''}`}
    >
      <span className="lock-chip__icon" aria-hidden="true">
        {spotted ? <Crosshair size={24} weight="bold" /> : <Eye size={24} weight="bold" />}
      </span>
      <span>{text}</span>
    </div>
  );
}
