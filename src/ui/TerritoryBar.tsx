import { selectTiles } from '../store/selectors';
import { useGameStore } from '../store/useGameStore';
import { SPECIES_NAMES } from './tokens';

const selectPlayerTiles = selectTiles('PLAYER');
const selectEnemyTiles = selectTiles('ENEMY');

/** Who owns more of the board: two bars sized by living tiles, with the numbers on them. */
export function TerritoryBar() {
  const playerTiles = useGameStore(selectPlayerTiles);
  const enemyTiles = useGameStore(selectEnemyTiles);

  return (
    <div
      className="territory"
      role="img"
      aria-label={`Territory: ${SPECIES_NAMES.PLAYER} ${playerTiles} tiles, ${SPECIES_NAMES.ENEMY} ${enemyTiles} tiles`}
    >
      <div className="territory__side territory__side--player" style={{ flexGrow: playerTiles, flexBasis: 0 }}>
        {playerTiles}
      </div>
      <div className="territory__side territory__side--enemy" style={{ flexGrow: enemyTiles, flexBasis: 0 }}>
        {enemyTiles}
      </div>
    </div>
  );
}
