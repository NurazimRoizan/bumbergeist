import { OPPONENT_PRESETS } from '../core';
import {
  selectLockHolder,
  selectMaxRounds,
  selectOpponentId,
  selectRound,
  selectTiles,
} from '../store/selectors';
import { useGameStore, type OpponentId } from '../store/useGameStore';
import { SPECIES_NAMES } from './tokens';

const selectPlayerTiles = selectTiles('PLAYER');
const selectEnemyTiles = selectTiles('ENEMY');

interface OpponentOption {
  id: OpponentId;
  label: string;
}

const OPPONENT_OPTIONS: readonly OpponentOption[] = [
  ...OPPONENT_PRESETS.map((p): OpponentOption => ({
    id: `L${p.level}` as OpponentId,
    label: `Level ${p.level}: ${p.name}`,
  })),
  { id: 'CUSTOM', label: 'Custom Sandbox' },
];

const isOpponentId = (value: string): value is OpponentId =>
  OPPONENT_OPTIONS.some((o) => o.id === value);

export function Header() {
  const opponentId = useGameStore(selectOpponentId);
  const selectOpponent = useGameStore((s) => s.selectOpponent);
  const round = useGameStore(selectRound);
  const maxRounds = useGameStore(selectMaxRounds);
  const playerTiles = useGameStore(selectPlayerTiles);
  const enemyTiles = useGameStore(selectEnemyTiles);
  const lockHolder = useGameStore(selectLockHolder);

  const lockText =
    lockHolder === 'NONE' ? 'No target spotted' : `${SPECIES_NAMES[lockHolder]} have spotted a target`;

  return (
    <header className="header">
      <select
        className="opponent-select"
        aria-label="Choose opponent"
        value={opponentId}
        onChange={(e) => {
          if (isOpponentId(e.target.value)) selectOpponent(e.target.value);
        }}
      >
        {OPPONENT_OPTIONS.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>

      <span className="round" aria-label={`Round ${round} of ${maxRounds}`}>
        Round {round} / {maxRounds}
      </span>

      <div
        className="territory"
        role="img"
        aria-label={`Territory: ${SPECIES_NAMES.PLAYER} ${playerTiles} tiles, ${SPECIES_NAMES.ENEMY} ${enemyTiles} tiles`}
      >
        <div
          className="territory__side territory__side--player"
          style={{ flexGrow: playerTiles, flexBasis: 0 }}
        >
          {playerTiles}
        </div>
        <div
          className="territory__side territory__side--enemy"
          style={{ flexGrow: enemyTiles, flexBasis: 0 }}
        >
          {enemyTiles}
        </div>
      </div>

      <span
        className={`lock-chip${lockHolder === 'PLAYER' ? ' lock-chip--player' : ''}${lockHolder === 'ENEMY' ? ' lock-chip--enemy' : ''}`}
        role="img"
        aria-label={lockText}
      >
        !
      </span>
    </header>
  );
}
